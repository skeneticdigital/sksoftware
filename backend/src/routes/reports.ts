import { Router } from 'express';
import xlsx from 'xlsx';
import PDFDocument from 'pdfkit';
import db from '../config/db.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = Router();

function getTodayDateString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Admin Dashboard Main Overview
router.get('/dashboard-overview', authenticate, requireAdmin, async (_req, res) => {
  const today = getTodayDateString();
  const nowIso = new Date().toISOString();

  const totalEmp = Number((await db('employees').whereNot({ status: 'inactive' }).count('id as c').first())?.c || 0);
  const todayAtt = await db('attendance_records').where({ attendance_date: today });

  const presentToday = todayAtt.filter((r) => ['present', 'late', 'half_day'].includes(r.attendance_status)).length;
  const absentToday = Math.max(0, totalEmp - presentToday);
  const currentlyWorking = todayAtt.filter((r) => r.check_in_time && !r.check_out_time).length;
  const lateEmployees = todayAtt.filter((r) => r.attendance_status === 'late' || r.late_minutes > 0).length;

  const allTasks = await db('tasks').select('status');
  const activeTasks = allTasks.filter((t) => t.status === 'in_progress' || t.status === 'under_review').length;
  const pendingTasks = allTasks.filter((t) => t.status === 'not_started').length;
  const completedTasks = allTasks.filter((t) => t.status === 'completed').length;

  const upcomingTests = Number((await db('tests').where('start_time', '>', nowIso).count('id as c').first())?.c || 0);
  const completedTests = Number((await db('test_attempts').whereNot({ status: 'in_progress' }).count('id as c').first())?.c || 0);

  // 7-day attendance trend
  const trend: { date: string; present: number; late: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const recs = await db('attendance_records').where({ attendance_date: ds });
    trend.push({
      date: ds.slice(5),
      present: recs.filter((r) => ['present', 'late', 'half_day'].includes(r.attendance_status)).length,
      late: recs.filter((r) => r.attendance_status === 'late').length,
    });
  }

  // Department-wise employee stats
  const deptStats = await db('departments')
    .leftJoin('employees', 'departments.id', 'employees.department_id')
    .select('departments.name')
    .count('employees.id as count')
    .groupBy('departments.id', 'departments.name');

  // Recent attendance activity
  const recentAttendance = await db('attendance_records')
    .join('employees', 'attendance_records.employee_id', 'employees.id')
    .select(
      'attendance_records.*',
      'employees.employee_code',
      'employees.name as employee_name'
    )
    .orderBy('attendance_records.updated_at', 'desc')
    .limit(8);

  // Recent exam results overview
  const recentExamResults = await db('test_attempts')
    .join('tests', 'test_attempts.test_id', 'tests.id')
    .join('employees', 'test_attempts.employee_id', 'employees.id')
    .whereNot('test_attempts.status', 'in_progress')
    .select(
      'test_attempts.id',
      'test_attempts.total_marks_obtained',
      'test_attempts.passed',
      'test_attempts.status',
      'test_attempts.submitted_at',
      'tests.name as test_name',
      'tests.total_marks',
      'employees.name as employee_name',
      'employees.employee_code'
    )
    .orderBy('test_attempts.submitted_at', 'desc')
    .limit(6);

  res.json({
    cards: {
      totalEmployees: totalEmp,
      presentToday,
      absentToday,
      currentlyWorking,
      lateEmployees,
      activeTasks,
      pendingTasks,
      completedTasks,
      upcomingTests,
      completedTests,
    },
    attendanceTrend: trend,
    departmentStats: deptStats.map((d: any) => ({ name: d.name, count: Number(d.count) })),
    recentAttendance,
    recentExamResults,
  });
});

// Generate structured report data
async function buildReportRows(type: string, query: any): Promise<{ title: string; rows: Record<string, any>[] }> {
  const { from, to, department_id, employee_id } = query;

  if (type === 'task_performance') {
    const rows = await db('tasks')
      .leftJoin('task_assignments', 'tasks.id', 'task_assignments.task_id')
      .leftJoin('employees', 'task_assignments.employee_id', 'employees.id')
      .select(
        'employees.employee_code as Employee ID',
        'employees.name as Employee Name',
        'tasks.title as Task Title',
        'tasks.priority as Priority',
        'tasks.status as Status',
        'tasks.progress_percent as Progress (%)',
        'tasks.deadline as Deadline'
      );
    return { title: 'Task Performance Report', rows };
  }

  if (type === 'test_performance') {
    const rows = await db('test_attempts')
      .join('tests', 'test_attempts.test_id', 'tests.id')
      .join('employees', 'test_attempts.employee_id', 'employees.id')
      .select(
        'employees.employee_code as Employee ID',
        'employees.name as Employee Name',
        'tests.name as Test Name',
        'test_attempts.status as Status',
        'test_attempts.total_marks_obtained as Marks Obtained',
        'tests.total_marks as Total Marks',
        'test_attempts.passed as Passed',
        'test_attempts.violation_count as Violations'
      );
    return { title: 'Test Performance Report', rows };
  }

  if (type === 'department') {
    const rows = await db('departments')
      .leftJoin('employees', 'departments.id', 'employees.department_id')
      .select('departments.code as Dept Code', 'departments.name as Department')
      .count('employees.id as Total Employees')
      .groupBy('departments.id', 'departments.code', 'departments.name');
    return { title: 'Department-wise Report', rows };
  }

  // Attendance-based reports: daily, weekly, monthly, employee, late_arrival, working_hours
  const q = db('attendance_records')
    .join('employees', 'attendance_records.employee_id', 'employees.id')
    .leftJoin('departments', 'employees.department_id', 'departments.id')
    .select(
      'attendance_records.attendance_date as Date',
      'employees.employee_code as Employee ID',
      'employees.name as Employee Name',
      'departments.name as Department',
      'attendance_records.check_in_time as Check-In',
      'attendance_records.check_out_time as Check-Out',
      'attendance_records.working_minutes as Working Minutes',
      'attendance_records.late_minutes as Late Minutes',
      'attendance_records.overtime_minutes as Overtime Minutes',
      'attendance_records.location_status as Location Status',
      'attendance_records.attendance_status as Attendance Status'
    );

  if (from) q.where('attendance_records.attendance_date', '>=', String(from));
  if (to) q.where('attendance_records.attendance_date', '<=', String(to));
  if (department_id) q.where('employees.department_id', Number(department_id));
  if (employee_id) q.where('attendance_records.employee_id', Number(employee_id));
  if (type === 'late_arrival') q.where('attendance_records.late_minutes', '>', 0);

  const rows = await q.orderBy('attendance_records.attendance_date', 'desc').limit(1000);
  const titleMap: Record<string, string> = {
    daily: 'Daily Attendance Report',
    weekly: 'Weekly Attendance Report',
    monthly: 'Monthly Attendance Report',
    employee: 'Employee Attendance Report',
    late_arrival: 'Late Arrival Report',
    working_hours: 'Working Hours Report',
  };
  return { title: titleMap[type] || 'Attendance Report', rows };
}

router.get('/preview', authenticate, requireAdmin, async (req, res) => {
  const type = String(req.query.type || 'monthly');
  const { title, rows } = await buildReportRows(type, req.query);
  res.json({ title, count: rows.length, rows });
});

router.get('/export/excel', authenticate, requireAdmin, async (req, res) => {
  const type = String(req.query.type || 'monthly');
  const { title, rows } = await buildReportRows(type, req.query);

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(rows.length ? rows : [{ Message: 'No records found for selected filters' }]);
  xlsx.utils.book_append_sheet(wb, ws, 'Report');
  const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Disposition', `attachment; filename="${type}-report.xlsx"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

router.get('/export/pdf', authenticate, requireAdmin, async (req, res) => {
  const type = String(req.query.type || 'monthly');
  const { title, rows } = await buildReportRows(type, req.query);

  res.setHeader('Content-Disposition', `attachment; filename="${type}-report.pdf"`);
  res.setHeader('Content-Type', 'application/pdf');

  const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
  doc.pipe(res);

  doc.fontSize(18).text(`SKSoftware — ${title}`, { align: 'left' });
  doc.fontSize(10).fillColor('#555555').text(`Generated on: ${new Date().toLocaleString()} | Total Records: ${rows.length}`);
  doc.moveDown(1);

  if (rows.length === 0) {
    doc.fontSize(12).fillColor('#000000').text('No records found for the selected criteria.');
  } else {
    const headers = Object.keys(rows[0]);
    doc.fontSize(9).fillColor('#111827').text(headers.join('  |  '));
    doc.moveDown(0.3);
    doc.moveTo(40, doc.y).lineTo(780, doc.y).stroke();
    doc.moveDown(0.3);

    for (const r of rows.slice(0, 150)) {
      const line = headers.map((h) => String(r[h] ?? '-').slice(0, 22)).join('  |  ');
      doc.fontSize(8).fillColor('#374151').text(line);
    }
  }

  doc.end();
});

export default router;
