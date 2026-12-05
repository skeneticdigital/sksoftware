import bcrypt from 'bcryptjs';
import db from '../config/db.js';
import { runMigrations } from './migrate.js';

export async function runSeed() {
  await runMigrations();

  // 1. Default Super Admin
  const existingAdmin = await db('admins').where({ email: 'admin@sksoftware.com' }).first();
  let adminId: number;
  if (!existingAdmin) {
    const hash = await bcrypt.hash('Admin@123', 10);
    const [id] = await db('admins').insert({
      name: 'Super Admin',
      email: 'admin@sksoftware.com',
      password_hash: hash,
      role: 'super_admin',
      is_active: true,
    });
    adminId = Number(id);
  } else {
    adminId = existingAdmin.id;
  }

  // 2. Departments
  const defaultDepartments = [
    { name: 'Engineering', code: 'ENG', description: 'Software Development & Architecture' },
    { name: 'Human Resources', code: 'HR', description: 'People Operations & Talent' },
    { name: 'Product & Design', code: 'PRD', description: 'Product Management & UI/UX' },
    { name: 'Quality Assurance', code: 'QA', description: 'Testing & Automation' },
    { name: 'Operations', code: 'OPS', description: 'Business Operations & Support' },
  ];
  for (const dept of defaultDepartments) {
    const exists = await db('departments').where({ code: dept.code }).first();
    if (!exists) await db('departments').insert(dept);
  }
  const departments = await db('departments').select('*');

  // 3. Roles & Permissions
  const defaultRoles = [
    { name: 'Employee', description: 'Standard employee account' },
    { name: 'Team Lead', description: 'Team lead with standard employee access' },
    { name: 'Manager', description: 'Department manager' },
  ];
  for (const role of defaultRoles) {
    const exists = await db('roles').where({ name: role.name }).first();
    if (!exists) await db('roles').insert(role);
  }
  const empRole = await db('roles').where({ name: 'Employee' }).first();

  const defaultPerms = [
    { code: 'work_monitoring', name: 'Work Monitoring', description: 'Access to Work Monitoring module' },
    { code: 'task_monitoring', name: 'Task Monitoring', description: 'Access to Task Monitoring module' },
    { code: 'view_exam_results', name: 'View Exam Results', description: 'Can view completed exam results' },
  ];
  for (const perm of defaultPerms) {
    const exists = await db('permissions').where({ code: perm.code }).first();
    if (!exists) await db('permissions').insert(perm);
  }

  // 4. Primary Office Location (Configurable by Admin)
  const existingOffice = await db('office_locations').first();
  if (!existingOffice) {
    await db('office_locations').insert({
      name: 'Skenetic Digital',
      address: '137/24 Bhagavathi Bhavanam, SBI Opposite, Srivilliputtur - 626125.',
      latitude: 9.5081393,
      longitude: 77.6328181,
      radius_meters: 150,
      is_primary: true,
      is_active: true,
    });
  }

  // 5. Global Attendance Settings
  const existingAttSetting = await db('attendance_settings').where({ scope_type: 'global' }).first();
  if (!existingAttSetting) {
    await db('attendance_settings').insert({
      scope_type: 'global',
      first_checkin_time: '09:00:00',
      last_checkin_time: '10:05:00',
      grace_period_minutes: 5,
      late_rule: 'mark_late',
      office_start_time: '10:00:00',
      office_end_time: '18:00:00',
      full_day_hours: 8.0,
      half_day_hours: 4.0,
      overtime_after_hours: 8.5,
      break_duration_minutes: 60,
      weekly_working_days: 'Mon,Tue,Wed,Thu,Fri',
      require_gps: true,
      max_gps_accuracy_meters: 150,
    });
  }

  // 6. Company Settings
  const existingCompany = await db('company_settings').first();
  if (!existingCompany) {
    await db('company_settings').insert({
      company_name: 'ITS',
      company_address: '100 Tech Park Avenue, Innovation District',
      weekly_holidays: 'Sat,Sun',
      annual_leave_quota: 18,
      default_exam_allowed_violations: 0,
      default_exam_violation_action: 'terminate',
      email_notifications_enabled: false,
      in_app_notifications_enabled: true,
    });
  }

  // 7. Seed 10 Initial Users ONLY if the employees table is completely empty
  const existingEmpCount = await db('employees').count('id as c').first();
  if (Number(existingEmpCount?.c || 0) === 0) {
    const empPasswordHash = await bcrypt.hash('Employee@123', 10);
    const sampleEmployees = [
      { code: 'EMP001', name: 'Aarav Sharma', email: 'emp001@sksoftware.com', deptCode: 'ENG', designation: 'Senior Software Engineer', phone: '+91-9876543210', workMon: true, taskMon: true },
      { code: 'EMP002', name: 'Priya Nair', email: 'emp002@sksoftware.com', deptCode: 'ENG', designation: 'Full Stack Developer', phone: '+91-9876543211', workMon: false, taskMon: false },
      { code: 'EMP003', name: 'Rohan Verma', email: 'emp003@sksoftware.com', deptCode: 'PRD', designation: 'UI/UX Designer', phone: '+91-9876543212', workMon: true, taskMon: false },
      { code: 'EMP004', name: 'Ananya Iyer', email: 'emp004@sksoftware.com', deptCode: 'QA', designation: 'QA Automation Lead', phone: '+91-9876543213', workMon: false, taskMon: true },
      { code: 'EMP005', name: 'Vikram Patel', email: 'emp005@sksoftware.com', deptCode: 'HR', designation: 'HR Specialist', phone: '+91-9876543214', workMon: false, taskMon: false },
      { code: 'EMP006', name: 'Meera Krishnan', email: 'emp006@sksoftware.com', deptCode: 'ENG', designation: 'Backend Engineer', phone: '+91-9876543215', workMon: true, taskMon: true },
      { code: 'EMP007', name: 'Karthik Reddy', email: 'emp007@sksoftware.com', deptCode: 'OPS', designation: 'Operations Analyst', phone: '+91-9876543216', workMon: false, taskMon: false },
      { code: 'EMP008', name: 'Sneha Gupta', email: 'emp008@sksoftware.com', deptCode: 'PRD', designation: 'Product Manager', phone: '+91-9876543217', workMon: true, taskMon: true },
      { code: 'EMP009', name: 'Arjun Menon', email: 'emp009@sksoftware.com', deptCode: 'QA', designation: 'Test Engineer', phone: '+91-9876543218', workMon: false, taskMon: false },
      { code: 'EMP010', name: 'Divya Joshi', email: 'emp010@sksoftware.com', deptCode: 'ENG', designation: 'Frontend Engineer', phone: '+91-9876543219', workMon: false, taskMon: false },
    ];

    for (const emp of sampleEmployees) {
      const dept = departments.find((d) => d.code === emp.deptCode);
      const [empId] = await db('employees').insert({
        employee_code: emp.code,
        name: emp.name,
        email: emp.email,
        department_id: dept?.id || null,
        role_id: empRole?.id || null,
        designation: emp.designation,
        joining_date: '2025-01-15',
        contact_number: emp.phone,
        status: 'active',
        created_by: adminId,
      });
      await db('employee_credentials').insert({
        employee_id: Number(empId),
        password_hash: empPasswordHash,
      });
      await db('employee_permissions').insert({
        employee_id: Number(empId),
        work_monitoring_enabled: emp.workMon,
        task_monitoring_enabled: emp.taskMon,
        can_view_exam_results: true,
        updated_by: adminId,
      });
    }
  }

  // 8. Seed a Sample Question Bank & Questions
  const existingBank = await db('question_banks').first();
  if (!existingBank) {
    const [bankId] = await db('question_banks').insert({
      name: 'Core Engineering & Policy Assessment',
      category: 'General Technical',
      description: 'Standard assessment questions covering web engineering, security, and company policies.',
      created_by: adminId,
    });

    const [q1] = await db('questions').insert({
      question_bank_id: Number(bankId),
      title: 'HTTP Status Code for Unauthorized',
      description: 'Which HTTP status code indicates that authentication is required and has failed or has not yet been provided?',
      question_type: 'mcq',
      marks: 2,
      negative_marks: 0.5,
      difficulty: 'easy',
      category: 'Web Engineering',
      explanation: '401 Unauthorized indicates missing or invalid authentication credentials.',
      created_by: adminId,
    });
    await db('question_options').insert([
      { question_id: Number(q1), option_label: 'A', option_text: '400 Bad Request', is_correct: false, sort_order: 1 },
      { question_id: Number(q1), option_label: 'B', option_text: '401 Unauthorized', is_correct: true, sort_order: 2 },
      { question_id: Number(q1), option_label: 'C', option_text: '403 Forbidden', is_correct: false, sort_order: 3 },
      { question_id: Number(q1), option_label: 'D', option_text: '404 Not Found', is_correct: false, sort_order: 4 },
    ]);

    const [q2] = await db('questions').insert({
      question_bank_id: Number(bankId),
      title: 'Server-Side Validation',
      description: 'Attendance timestamps and exam timers should always be validated using server time rather than client device time.',
      question_type: 'true_false',
      correct_answer: 'true',
      marks: 2,
      negative_marks: 0,
      difficulty: 'easy',
      category: 'Security',
      explanation: 'Client clocks can be manipulated by users; server time is authoritative.',
      created_by: adminId,
    });
    await db('question_options').insert([
      { question_id: Number(q2), option_label: 'A', option_text: 'True', is_correct: true, sort_order: 1 },
      { question_id: Number(q2), option_label: 'B', option_text: 'False', is_correct: false, sort_order: 2 },
    ]);

    await db('questions').insert({
      question_bank_id: Number(bankId),
      title: 'Explain Role-Based Access Control (RBAC)',
      description: 'Briefly explain how Role-Based Access Control (RBAC) protects sensitive administrative endpoints in an enterprise web application.',
      question_type: 'short_answer',
      correct_answer: 'RBAC restricts system access to authorized users based on assigned roles and server-side permission checks.',
      marks: 5,
      negative_marks: 0,
      difficulty: 'medium',
      category: 'Security',
      created_by: adminId,
    });
  }

  console.log('Seed completed successfully.');
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('seed.ts')) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
