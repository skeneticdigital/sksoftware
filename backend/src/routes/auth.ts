import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import db, { toSqlDateTime } from '../config/db.js';
import { authenticate, requireAdmin, requireEmployee, signToken } from '../middleware/auth.js';
import { logAudit } from '../services/audit.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6),
});

// Admin Login
router.post('/admin/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Valid email and password are required' });

  const { email, password } = parsed.data;
  const adminCountRow = await db('admins').count('id as c').first();
  if (Number(adminCountRow?.c || 0) === 0) {
    const hash = await bcrypt.hash('Admin@123', 10);
    await db('admins').insert({
      name: 'Super Admin',
      email: 'admin@sksoftware.com',
      password_hash: hash,
      role: 'super_admin',
      is_active: true,
    });
  }
  const admin = await db('admins').where({ email: email.toLowerCase().trim() }).first();
  if (!admin || !admin.is_active) {
    return res.status(401).json({ error: 'Invalid admin credentials' });
  }

  const valid = await bcrypt.compare(password, admin.password_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid admin credentials' });
  }

  await db('admins').where({ id: admin.id }).update({ last_login_at: toSqlDateTime() });
  const token = signToken({ id: admin.id, email: admin.email, userType: 'admin', role: admin.role });

  await logAudit({
    actorType: 'admin',
    actorId: admin.id,
    action: 'ADMIN_LOGIN',
    entityType: 'admin',
    entityId: admin.id,
    ipAddress: req.ip,
  });

  res.json({
    token,
    user: {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      userType: 'admin',
    },
  });
});

// Admin Change Password
router.post('/admin/change-password', authenticate, requireAdmin, async (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'New password must be at least 6 characters' });

  const admin = await db('admins').where({ id: req.user!.id }).first();
  const valid = await bcrypt.compare(parsed.data.currentPassword, admin.password_hash);
  if (!valid) return res.status(400).json({ error: 'Current password is incorrect' });

  const hash = await bcrypt.hash(parsed.data.newPassword, 10);
  await db('admins').where({ id: admin.id }).update({ password_hash: hash, updated_at: new Date().toISOString() });
  await logAudit({ actorType: 'admin', actorId: admin.id, action: 'CHANGE_PASSWORD', entityType: 'admin', entityId: admin.id, ipAddress: req.ip });

  res.json({ message: 'Admin password updated successfully' });
});

// Employee Login
router.post('/employee/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Valid email and password are required' });

  const { email, password } = parsed.data;
  const employee = await db('employees')
    .leftJoin('departments', 'employees.department_id', 'departments.id')
    .select('employees.*', 'departments.name as department_name')
    .where('employees.email', email.toLowerCase().trim())
    .first();

  if (!employee || employee.status === 'inactive') {
    return res.status(401).json({ error: 'Invalid user credentials or account deactivated' });
  }

  const cred = await db('employee_credentials').where({ employee_id: employee.id }).first();
  if (!cred) return res.status(401).json({ error: 'Credentials not configured for this user' });

  const valid =
    (await bcrypt.compare(password, cred.password_hash)) ||
    (password !== password.trim() && (await bcrypt.compare(password.trim(), cred.password_hash)));
  if (!valid) {
    await db('employee_credentials').where({ employee_id: employee.id }).increment('failed_attempts', 1);
    return res.status(401).json({ error: 'Invalid user credentials' });
  }

  await db('employee_credentials')
    .where({ employee_id: employee.id })
    .update({ failed_attempts: 0, last_login_at: toSqlDateTime() });

  const perms = await db('employee_permissions').where({ employee_id: employee.id }).first();
  const token = signToken({ id: employee.id, email: employee.email, userType: 'employee', role: 'employee' });

  await logAudit({
    actorType: 'employee',
    actorId: employee.id,
    action: 'EMPLOYEE_LOGIN',
    entityType: 'employee',
    entityId: employee.id,
    ipAddress: req.ip,
  });

  res.json({
    token,
    user: {
      id: employee.id,
      employee_code: employee.employee_code,
      name: employee.name,
      email: employee.email,
      department_id: employee.department_id,
      department_name: employee.department_name,
      designation: employee.designation,
      profile_photo: employee.profile_photo,
      userType: 'employee',
      permissions: {
        work_monitoring_enabled: Boolean(perms?.work_monitoring_enabled),
        task_monitoring_enabled: Boolean(perms?.task_monitoring_enabled),
        can_view_exam_results: perms ? Boolean(perms.can_view_exam_results) : true,
      },
    },
  });
});

// Employee Change Password
router.post('/employee/change-password', authenticate, requireEmployee, async (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'New password must be at least 6 characters' });

  const cred = await db('employee_credentials').where({ employee_id: req.user!.id }).first();
  const valid = await bcrypt.compare(parsed.data.currentPassword, cred.password_hash);
  if (!valid) return res.status(400).json({ error: 'Current password is incorrect' });

  const hash = await bcrypt.hash(parsed.data.newPassword, 10);
  await db('employee_credentials')
    .where({ employee_id: req.user!.id })
    .update({ password_hash: hash, must_change_password: false, updated_at: new Date().toISOString() });

  res.json({ message: 'Password updated successfully' });
});

// Current authenticated user (refreshes permissions from DB)
router.get('/me', authenticate, async (req, res) => {
  if (req.user!.userType === 'admin') {
    const admin = await db('admins').where({ id: req.user!.id }).first();
    if (!admin) return res.status(401).json({ error: 'Admin not found' });
    return res.json({
      user: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        userType: 'admin',
      },
    });
  }

  const employee = await db('employees')
    .leftJoin('departments', 'employees.department_id', 'departments.id')
    .select('employees.*', 'departments.name as department_name')
    .where('employees.id', req.user!.id)
    .first();

  if (!employee || employee.status === 'inactive') {
    return res.status(401).json({ error: 'Employee account inactive' });
  }

  const perms = await db('employee_permissions').where({ employee_id: employee.id }).first();
  res.json({
    user: {
      id: employee.id,
      employee_code: employee.employee_code,
      name: employee.name,
      email: employee.email,
      department_id: employee.department_id,
      department_name: employee.department_name,
      designation: employee.designation,
      joining_date: employee.joining_date,
      contact_number: employee.contact_number,
      profile_photo: employee.profile_photo,
      status: employee.status,
      userType: 'employee',
      permissions: {
        work_monitoring_enabled: Boolean(perms?.work_monitoring_enabled),
        task_monitoring_enabled: Boolean(perms?.task_monitoring_enabled),
        can_view_exam_results: perms ? Boolean(perms.can_view_exam_results) : true,
      },
    },
  });
});

export default router;
