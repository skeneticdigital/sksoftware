import { Router } from 'express';
import bcrypt from 'bcryptjs';
import xlsx from 'xlsx';
import fs from 'fs';
import db, { toSqlDateTime } from '../config/db.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { uploadPhoto, uploadImportFile } from '../config/upload.js';
import { logAudit } from '../services/audit.js';

const router = Router();

// List departments (authenticated users)
router.get('/departments', authenticate, async (_req, res) => {
  const departments = await db('departments').orderBy('name', 'asc');
  res.json({ departments });
});

router.post('/departments', authenticate, requireAdmin, async (req, res) => {
  const { name, code, description } = req.body;
  if (!name || !code) return res.status(400).json({ error: 'Department name and code are required' });
  try {
    const [id] = await db('departments').insert({ name: name.trim(), code: code.trim().toUpperCase(), description: description || null });
    const dept = await db('departments').where({ id }).first();
    res.status(201).json({ department: dept });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Could not create department' });
  }
});

// List employees with search, department, status, pagination
router.get('/', authenticate, requireAdmin, async (req, res) => {
  const search = String(req.query.search || '').trim();
  const departmentId = req.query.department_id ? Number(req.query.department_id) : null;
  const status = String(req.query.status || '').trim();
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
  const offset = (page - 1) * limit;

  const baseQuery = db('employees')
    .leftJoin('departments', 'employees.department_id', 'departments.id')
    .leftJoin('employee_permissions', 'employees.id', 'employee_permissions.employee_id');

  if (search) {
    baseQuery.where((qb) => {
      qb.where('employees.name', 'like', `%${search}%`)
        .orWhere('employees.employee_code', 'like', `%${search}%`)
        .orWhere('employees.email', 'like', `%${search}%`)
        .orWhere('employees.designation', 'like', `%${search}%`);
    });
  }
  if (departmentId) baseQuery.where('employees.department_id', departmentId);
  if (status) baseQuery.where('employees.status', status);

  const countRow = await baseQuery.clone().count('employees.id as total').first();
  const total = Number(countRow?.total || 0);

  const employees = await baseQuery
    .clone()
    .select(
      'employees.*',
      'departments.name as department_name',
      'departments.code as department_code',
      'employee_permissions.work_monitoring_enabled',
      'employee_permissions.task_monitoring_enabled',
      'employee_permissions.can_view_exam_results'
    )
    .orderBy('employees.id', 'desc')
    .limit(limit)
    .offset(offset);

  res.json({ employees, total, page, limit, totalPages: Math.ceil(total / limit) });
});

// Get single employee full profile (attendance history, tasks, test results)
router.get('/:id', authenticate, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const employee = await db('employees')
    .leftJoin('departments', 'employees.department_id', 'departments.id')
    .leftJoin('employee_permissions', 'employees.id', 'employee_permissions.employee_id')
    .select(
      'employees.*',
      'departments.name as department_name',
      'employee_permissions.work_monitoring_enabled',
      'employee_permissions.task_monitoring_enabled',
      'employee_permissions.can_view_exam_results'
    )
    .where('employees.id', id)
    .first();

  if (!employee) return res.status(404).json({ error: 'Employee not found' });

  const attendance = await db('attendance_records')
    .where({ employee_id: id })
    .orderBy('attendance_date', 'desc')
    .limit(30);

  const tasks = await db('tasks')
    .join('task_assignments', 'tasks.id', 'task_assignments.task_id')
    .where('task_assignments.employee_id', id)
    .select('tasks.*')
    .orderBy('tasks.deadline', 'desc');

  const testAttempts = await db('test_attempts')
    .join('tests', 'test_attempts.test_id', 'tests.id')
    .where('test_attempts.employee_id', id)
    .select('test_attempts.*', 'tests.name as test_name', 'tests.total_marks', 'tests.passing_marks')
    .orderBy('test_attempts.started_at', 'desc');

  res.json({ employee, attendance, tasks, testAttempts });
});

// Create employee
router.post('/', authenticate, requireAdmin, uploadPhoto.single('profile_photo'), async (req, res) => {
  const {
    employee_code,
    name,
    email,
    password,
    department_id,
    designation,
    joining_date,
    contact_number,
    status,
  } = req.body;

  if (!employee_code || !name || !email || !password || !designation || !joining_date) {
    return res.status(400).json({ error: 'Missing required employee fields' });
  }

  try {
    const hash = await bcrypt.hash(String(password).trim(), 10);
    const photoUrl = req.file ? `/uploads/photos/${req.file.filename}` : null;

    const [empId] = await db('employees').insert({
      employee_code: String(employee_code).trim().toUpperCase(),
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      department_id: department_id ? Number(department_id) : null,
      designation: String(designation).trim(),
      joining_date: String(joining_date),
      contact_number: contact_number ? String(contact_number).trim() : null,
      profile_photo: photoUrl,
      status: status || 'active',
      created_by: req.user!.id,
    });

    await db('employee_credentials').insert({
      employee_id: Number(empId),
      password_hash: hash,
    });

    await db('employee_permissions').insert({
      employee_id: Number(empId),
      work_monitoring_enabled: false,
      task_monitoring_enabled: false,
      can_view_exam_results: true,
      updated_by: req.user!.id,
    });

    await logAudit({
      actorType: 'admin',
      actorId: req.user!.id,
      action: 'CREATE_EMPLOYEE',
      entityType: 'employee',
      entityId: Number(empId),
      details: { employee_code, email },
      ipAddress: req.ip,
    });

    const created = await db('employees').where({ id: empId }).first();
    res.status(201).json({ employee: created });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create employee (duplicate email or Employee ID?)' });
  }
});

// Update employee
router.put('/:id', authenticate, requireAdmin, uploadPhoto.single('profile_photo'), async (req, res) => {
  const id = Number(req.params.id);
  const existing = await db('employees').where({ id }).first();
  if (!existing) return res.status(404).json({ error: 'User not found' });

  const updates: Record<string, any> = { updated_at: toSqlDateTime() };
  const fields = ['employee_code', 'name', 'email', 'designation', 'joining_date', 'contact_number', 'status'];
  for (const f of fields) {
    if (req.body[f] !== undefined && req.body[f] !== '') {
      updates[f] = f === 'email' ? String(req.body[f]).toLowerCase().trim() : req.body[f];
    }
  }
  if (req.body.department_id !== undefined) {
    updates.department_id = req.body.department_id ? Number(req.body.department_id) : null;
  }
  if (req.file) {
    updates.profile_photo = `/uploads/photos/${req.file.filename}`;
  }

  try {
    await db('employees').where({ id }).update(updates);
    if (req.body.password && String(req.body.password).trim().length >= 6) {
      const hash = await bcrypt.hash(String(req.body.password).trim(), 10);
      const existingCred = await db('employee_credentials').where({ employee_id: id }).first();
      if (existingCred) {
        await db('employee_credentials').where({ employee_id: id }).update({ password_hash: hash, updated_at: toSqlDateTime() });
      } else {
        await db('employee_credentials').insert({ employee_id: id, password_hash: hash });
      }
    }
    await logAudit({
      actorType: 'admin',
      actorId: req.user!.id,
      action: 'UPDATE_EMPLOYEE',
      entityType: 'employee',
      entityId: id,
      ipAddress: req.ip,
    });
    const updated = await db('employees').where({ id }).first();
    res.json({ employee: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update employee' });
  }
});

// Delete or deactivate employee
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const permanent = req.query.permanent === 'true';
  const existing = await db('employees').where({ id }).first();
  if (!existing) return res.status(404).json({ error: 'User not found' });

  if (permanent) {
    await db('employees').where({ id }).del();
  } else {
    await db('employees').where({ id }).update({ status: 'inactive', updated_at: toSqlDateTime() });
  }

  await logAudit({
    actorType: 'admin',
    actorId: req.user!.id,
    action: permanent ? 'DELETE_EMPLOYEE' : 'DEACTIVATE_EMPLOYEE',
    entityType: 'employee',
    entityId: id,
    ipAddress: req.ip,
  });

  res.json({ message: permanent ? 'User deleted' : 'User deactivated' });
});

// Bulk upload employees via Excel / CSV (supports 100+ employees)
router.post('/bulk-upload', authenticate, requireAdmin, uploadImportFile.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Please upload a CSV or Excel file' });

  try {
    const workbook = xlsx.readFile(req.file.path);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = xlsx.utils.sheet_to_json<Record<string, any>>(sheet);

    const departments = await db('departments').select('*');
    const deptByName = new Map(departments.map((d) => [d.name.toLowerCase(), d.id]));
    const deptByCode = new Map(departments.map((d) => [d.code.toLowerCase(), d.id]));

    let created = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const code = String(r.employee_code || r['Employee ID'] || r.employee_id || '').trim().toUpperCase();
      const name = String(r.name || r['Employee Name'] || '').trim();
      const email = String(r.email || r['Email'] || r['Email Address'] || '').trim().toLowerCase();
      const password = String(r.password || r['Password'] || 'Employee@123').trim();
      const designation = String(r.designation || r['Designation'] || 'Employee').trim();
      const joiningDate = String(r.joining_date || r['Joining Date'] || new Date().toISOString().slice(0, 10)).trim();
      const contact = String(r.contact_number || r['Contact Number'] || r.phone || '').trim();
      const deptRaw = String(r.department || r['Department'] || '').trim().toLowerCase();

      if (!code || !name || !email) {
        errors.push(`Row ${i + 2}: Missing employee_code, name, or email`);
        continue;
      }

      const deptId = deptByName.get(deptRaw) || deptByCode.get(deptRaw) || null;
      try {
        const hash = await bcrypt.hash(password, 10);
        const [empId] = await db('employees').insert({
          employee_code: code,
          name,
          email,
          department_id: deptId,
          designation,
          joining_date: joiningDate,
          contact_number: contact || null,
          status: 'active',
          created_by: req.user!.id,
        });
        await db('employee_credentials').insert({ employee_id: Number(empId), password_hash: hash });
        await db('employee_permissions').insert({
          employee_id: Number(empId),
          work_monitoring_enabled: false,
          task_monitoring_enabled: false,
          can_view_exam_results: true,
          updated_by: req.user!.id,
        });
        created++;
      } catch (err: any) {
        errors.push(`Row ${i + 2} (${email}): ${err.message}`);
      }
    }

    fs.unlink(req.file.path, () => {});
    await logAudit({
      actorType: 'admin',
      actorId: req.user!.id,
      action: 'BULK_UPLOAD_EMPLOYEES',
      entityType: 'employee',
      details: { totalRows: rows.length, created, errorCount: errors.length },
      ipAddress: req.ip,
    });

    res.json({ message: `Imported ${created} of ${rows.length} employees`, created, totalRows: rows.length, errors });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to parse uploaded file' });
  }
});

export default router;
