import { Router } from 'express';
import db, { toSqlDateTime } from '../config/db.js';
import { authenticate, requireAdmin, requireEmployee } from '../middleware/auth.js';
import { verifyEmployeeLocation } from '../services/geofence.js';
import { createNotification, logAudit } from '../services/audit.js';

const router = Router();

const APP_TIMEZONE = process.env.APP_TIMEZONE || 'Asia/Kolkata';

function getZonedParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: Number(parts.hour === '24' ? '0' : parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

function getTodayDateString(date = new Date()): string {
  const p = getZonedParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

function timeStringToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function dateToMinutesOfDay(date: Date): number {
  const p = getZonedParts(date);
  return p.hour * 60 + p.minute;
}

async function resolveAttendanceSettings(employeeId: number) {
  const emp = await db('employees').where({ id: employeeId }).first();
  const empSetting = await db('attendance_settings')
    .where({ scope_type: 'employee', employee_id: employeeId })
    .first();
  if (empSetting) return empSetting;

  if (emp?.department_id) {
    const deptSetting = await db('attendance_settings')
      .where({ scope_type: 'department', department_id: emp.department_id })
      .first();
    if (deptSetting) return deptSetting;
  }

  const globalSetting = await db('attendance_settings').where({ scope_type: 'global' }).first();
  return (
    globalSetting || {
      first_checkin_time: '09:00:00',
      last_checkin_time: '10:05:00',
      grace_period_minutes: 0,
      late_rule: 'mark_late',
      office_start_time: '10:00:00',
      office_end_time: '18:00:00',
      full_day_hours: 8,
      half_day_hours: 4,
      overtime_after_hours: 8.5,
      break_duration_minutes: 60,
      weekly_working_days: 'Mon,Tue,Wed,Thu,Fri',
      require_gps: true,
      max_gps_accuracy_meters: 150,
    }
  );
}

// Server Time endpoint
router.get('/server-time', authenticate, (_req, res) => {
  const now = new Date();
  res.json({
    serverTime: now.toISOString(),
    localDate: getTodayDateString(now),
    localTime: now.toTimeString().slice(0, 8),
  });
});

async function calculateEmployeeStreak(employeeId: number): Promise<{ currentStreak: number; longestStreak: number; checkedInToday: boolean }> {
  const rows = await db('attendance_records')
    .where({ employee_id: employeeId })
    .whereIn('attendance_status', ['present', 'late', 'half_day'])
    .select('attendance_date')
    .orderBy('attendance_date', 'desc');

  const uniqueDates = [...new Set(rows.map((r) => String(r.attendance_date).slice(0, 10)))];
  if (uniqueDates.length === 0) return { currentStreak: 0, longestStreak: 0, checkedInToday: false };

  const today = getTodayDateString();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = getTodayDateString(yesterdayDate);

  const dateSet = new Set(uniqueDates);
  const checkedInToday = dateSet.has(today);

  // Current streak: count backwards from today (or yesterday if not yet checked in today)
  let currentStreak = 0;
  const cursor = new Date();
  if (!checkedInToday) {
    if (!dateSet.has(yesterday)) {
      currentStreak = 0;
    } else {
      cursor.setDate(cursor.getDate() - 1);
      while (dateSet.has(getTodayDateString(cursor))) {
        currentStreak++;
        cursor.setDate(cursor.getDate() - 1);
      }
    }
  } else {
    while (dateSet.has(getTodayDateString(cursor))) {
      currentStreak++;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  // Longest streak
  const sortedAsc = [...uniqueDates].sort();
  let longestStreak = 1;
  let run = 1;
  for (let i = 1; i < sortedAsc.length; i++) {
    const prev = new Date(sortedAsc[i - 1] + 'T00:00:00');
    const curr = new Date(sortedAsc[i] + 'T00:00:00');
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    if (diffDays === 1) {
      run++;
      if (run > longestStreak) longestStreak = run;
    } else {
      run = 1;
    }
  }

  return { currentStreak, longestStreak, checkedInToday };
}

// Employee: Daily Streak
router.get('/my-streak', authenticate, requireEmployee, async (req, res) => {
  const streak = await calculateEmployeeStreak(req.user!.id);
  res.json(streak);
});

// Employee: Today's attendance & effective policy
router.get('/my-today', authenticate, requireEmployee, async (req, res) => {
  const now = new Date();
  const today = getTodayDateString(now);
  const record = await db('attendance_records')
    .where({ employee_id: req.user!.id, attendance_date: today })
    .first();
  const settings = await resolveAttendanceSettings(req.user!.id);
  const offices = await db('office_locations').where({ is_active: true }).orderBy('is_primary', 'desc');
  const streak = await calculateEmployeeStreak(req.user!.id);

  res.json({
    serverTime: now.toISOString(),
    today,
    record: record || null,
    settings,
    offices,
    streak,
  });
});

// Employee: Check In (Server time + GPS Geofencing)
router.post('/check-in', authenticate, requireEmployee, async (req, res) => {
  const employeeId = req.user!.id;
  const now = new Date();
  const today = getTodayDateString(now);

  // Prevent duplicate check-in
  const existing = await db('attendance_records')
    .where({ employee_id: employeeId, attendance_date: today })
    .first();
  if (existing && existing.check_in_time) {
    return res.status(400).json({ error: 'You have already checked in today.' });
  }

  const settings = await resolveAttendanceSettings(employeeId);
  const latitude = req.body.latitude !== undefined ? Number(req.body.latitude) : null;
  const longitude = req.body.longitude !== undefined ? Number(req.body.longitude) : null;
  const accuracy = req.body.accuracy !== undefined ? Number(req.body.accuracy) : null;

  // 1. Verify GPS Geofence
  const geo = await verifyEmployeeLocation({
    employeeId,
    latitude,
    longitude,
    accuracy,
    requireGps: Boolean(settings.require_gps),
    maxAccuracyMeters: Number(settings.max_gps_accuracy_meters || 150),
  });

  if (!geo.allowed) {
    await db('attendance_location_logs').insert({
      employee_id: employeeId,
      action_type: 'blocked_attempt',
      latitude,
      longitude,
      accuracy_meters: accuracy,
      distance_meters: geo.distanceMeters,
      verification_status: geo.status,
      ip_address: req.ip,
      user_agent: req.headers['user-agent']?.slice(0, 490) || null,
      reason: geo.reason,
    });

    const emp = await db('employees').where({ id: employeeId }).first();
    await createNotification({
      recipientType: 'admin',
      category: 'attendance_violation',
      title: 'Blocked Attendance Attempt',
      message: `${emp?.name} (${emp?.employee_code}) attempted check-in: ${geo.reason}`,
      link: '/admin/attendance',
    });

    return res.status(403).json({
      error: geo.reason,
      locationStatus: geo.status,
      distanceMeters: geo.distanceMeters,
    });
  }

  // 2. Server-time window validation
  const nowMin = dateToMinutesOfDay(now);
  const firstMin = timeStringToMinutes(settings.first_checkin_time);
  const lastMin = timeStringToMinutes(settings.last_checkin_time);
  const grace = Number(settings.grace_period_minutes || 0);

  if (nowMin < firstMin) {
    return res.status(400).json({
      error: `Check-in window has not opened yet. Allowed check-in starts at ${settings.first_checkin_time.slice(0, 5)}.`,
    });
  }

  let attendanceStatus: 'present' | 'late' = 'present';
  let lateMinutes = 0;

  if (nowMin > lastMin + grace) {
    lateMinutes = nowMin - lastMin;
    if (settings.late_rule === 'block_checkin') {
      return res.status(400).json({
        error: `Attendance window closed at ${settings.last_checkin_time.slice(0, 5)}. Contact Admin for an attendance correction.`,
      });
    }
    attendanceStatus = 'late';
  }

  const [recordId] = await db('attendance_records').insert({
    employee_id: employeeId,
    attendance_date: today,
    office_location_id: geo.officeId,
    check_in_time: toSqlDateTime(now),
    late_minutes: lateMinutes,
    location_status: geo.status,
    attendance_status: attendanceStatus,
  });

  await db('attendance_location_logs').insert({
    employee_id: employeeId,
    attendance_record_id: Number(recordId),
    action_type: 'check_in',
    latitude,
    longitude,
    accuracy_meters: accuracy,
    distance_meters: geo.distanceMeters,
    verification_status: geo.status,
    ip_address: req.ip,
    user_agent: req.headers['user-agent']?.slice(0, 490) || null,
    reason: geo.reason,
  });

  const emp = await db('employees').where({ id: employeeId }).first();
  await createNotification({
    recipientType: 'admin',
    category: attendanceStatus === 'late' ? 'late_arrival' : 'check_in',
    title: attendanceStatus === 'late' ? 'Late Check-In Alert' : 'Employee Checked In',
    message: `${emp?.name} (${emp?.employee_code}) checked in at ${now.toTimeString().slice(0, 5)} (${attendanceStatus.toUpperCase()}).`,
    link: '/admin/attendance',
  });
  await createNotification({
    recipientType: 'employee',
    recipientId: employeeId,
    category: 'attendance_confirmation',
    title: 'Check-In Confirmed',
    message: `Your check-in at ${now.toTimeString().slice(0, 5)} was recorded as ${attendanceStatus.toUpperCase()}.`,
    link: '/employee/attendance',
  });

  const record = await db('attendance_records').where({ id: recordId }).first();
  res.status(201).json({ message: 'Checked in successfully', record, location: geo });
});

// Employee: Check Out
router.post('/check-out', authenticate, requireEmployee, async (req, res) => {
  const employeeId = req.user!.id;
  const now = new Date();
  const today = getTodayDateString(now);

  const record = await db('attendance_records')
    .where({ employee_id: employeeId, attendance_date: today })
    .first();

  if (!record || !record.check_in_time) {
    return res.status(400).json({ error: 'Cannot check out before checking in today.' });
  }
  if (record.check_out_time) {
    return res.status(400).json({ error: 'You have already checked out today.' });
  }

  const settings = await resolveAttendanceSettings(employeeId);
  const checkInDate = new Date(record.check_in_time);
  const grossMinutes = Math.max(0, Math.round((now.getTime() - checkInDate.getTime()) / 60000));
  const breakMinutes = grossMinutes >= 300 ? Number(settings.break_duration_minutes || 0) : 0;
  const workingMinutes = Math.max(0, grossMinutes - breakMinutes);
  const workingHours = workingMinutes / 60;

  const officeEndMin = timeStringToMinutes(settings.office_end_time);
  const nowMin = dateToMinutesOfDay(now);
  const earlyDepartureMinutes = nowMin < officeEndMin ? officeEndMin - nowMin : 0;
  const overtimeMinutes =
    workingHours > Number(settings.overtime_after_hours || 8.5)
      ? Math.round((workingHours - Number(settings.full_day_hours || 8)) * 60)
      : 0;

  let finalStatus = record.attendance_status;
  if (workingHours < Number(settings.half_day_hours || 4)) {
    finalStatus = 'half_day';
  }

  await db('attendance_records').where({ id: record.id }).update({
    check_out_time: toSqlDateTime(now),
    working_minutes: workingMinutes,
    break_minutes: breakMinutes,
    early_departure_minutes: earlyDepartureMinutes,
    overtime_minutes: overtimeMinutes,
    attendance_status: finalStatus,
    updated_at: toSqlDateTime(now),
  });

  const latitude = req.body.latitude !== undefined ? Number(req.body.latitude) : null;
  const longitude = req.body.longitude !== undefined ? Number(req.body.longitude) : null;
  await db('attendance_location_logs').insert({
    employee_id: employeeId,
    attendance_record_id: record.id,
    action_type: 'check_out',
    latitude,
    longitude,
    verification_status: 'verified',
    ip_address: req.ip,
    user_agent: req.headers['user-agent']?.slice(0, 490) || null,
    reason: 'Check-out recorded',
  });

  const emp = await db('employees').where({ id: employeeId }).first();
  await createNotification({
    recipientType: 'admin',
    category: 'check_out',
    title: 'Employee Checked Out',
    message: `${emp?.name} (${emp?.employee_code}) checked out after ${(workingMinutes / 60).toFixed(2)} hrs.`,
    link: '/admin/attendance',
  });

  const updated = await db('attendance_records').where({ id: record.id }).first();
  res.json({ message: 'Checked out successfully', record: updated });
});

// Employee: Attendance History
router.get('/my-history', authenticate, requireEmployee, async (req, res) => {
  const month = String(req.query.month || '');
  const q = db('attendance_records').where({ employee_id: req.user!.id });
  if (month) q.where('attendance_date', 'like', `${month}%`);
  const records = await q.orderBy('attendance_date', 'desc').limit(100);
  res.json({ records });
});

// Employee: Request Attendance Correction
router.post('/corrections', authenticate, requireEmployee, async (req, res) => {
  const { attendance_date, requested_check_in, requested_check_out, reason } = req.body;
  if (!attendance_date || !reason) {
    return res.status(400).json({ error: 'Date and reason are required' });
  }
  const existing = await db('attendance_records')
    .where({ employee_id: req.user!.id, attendance_date })
    .first();

  const [id] = await db('attendance_correction_requests').insert({
    employee_id: req.user!.id,
    attendance_record_id: existing?.id || null,
    attendance_date,
    requested_check_in: requested_check_in || null,
    requested_check_out: requested_check_out || null,
    reason,
    status: 'pending',
  });

  const emp = await db('employees').where({ id: req.user!.id }).first();
  await createNotification({
    recipientType: 'admin',
    category: 'attendance_correction',
    title: 'Attendance Correction Request',
    message: `${emp?.name} requested a correction for ${attendance_date}.`,
    link: '/admin/attendance',
  });

  res.status(201).json({ id, message: 'Correction request submitted' });
});

// Admin: Attendance Summary
router.get('/admin/summary', authenticate, requireAdmin, async (req, res) => {
  const date = String(req.query.date || getTodayDateString());
  const monthPrefix = date.slice(0, 7);

  const totalEmpRow = await db('employees').whereNot({ status: 'inactive' }).count('id as count').first();
  const onLeaveRow = await db('employees').where({ status: 'on_leave' }).count('id as count').first();
  const todayRecords = await db('attendance_records').where({ attendance_date: date });

  const totalEmployees = Number(totalEmpRow?.count || 0);
  const onLeave = Number(onLeaveRow?.count || 0);
  const presentToday = todayRecords.filter((r) => ['present', 'late', 'half_day'].includes(r.attendance_status)).length;
  const lateArrivals = todayRecords.filter((r) => r.attendance_status === 'late' || r.late_minutes > 0).length;
  const currentlyInside = todayRecords.filter((r) => r.check_in_time && !r.check_out_time).length;
  const checkedOut = todayRecords.filter((r) => r.check_in_time && r.check_out_time).length;
  const absentToday = Math.max(0, totalEmployees - presentToday - onLeave);

  const monthRecords = await db('attendance_records')
    .where('attendance_date', 'like', `${monthPrefix}%`)
    .whereIn('attendance_status', ['present', 'late', 'half_day'])
    .count('id as count')
    .first();

  const dayOfMonth = Number(date.slice(8, 10)) || 1;
  const expectedPersonDays = Math.max(1, totalEmployees * dayOfMonth);
  const monthlyAttendancePercentage = Math.min(
    100,
    Math.round((Number(monthRecords?.count || 0) / expectedPersonDays) * 1000) / 10
  );

  res.json({
    date,
    totalEmployees,
    presentToday,
    absentToday,
    lateArrivals,
    currentlyInside,
    checkedOut,
    onLeave,
    monthlyAttendancePercentage,
  });
});

// Admin: Attendance Records Table with filters
router.get('/admin/records', authenticate, requireAdmin, async (req, res) => {
  const { date, from, to, employee_id, department_id, status } = req.query;

  const q = db('attendance_records')
    .join('employees', 'attendance_records.employee_id', 'employees.id')
    .leftJoin('departments', 'employees.department_id', 'departments.id')
    .select(
      'attendance_records.*',
      'employees.employee_code',
      'employees.name as employee_name',
      'departments.name as department_name'
    );

  if (date) q.where('attendance_records.attendance_date', String(date));
  if (from) q.where('attendance_records.attendance_date', '>=', String(from));
  if (to) q.where('attendance_records.attendance_date', '<=', String(to));
  if (employee_id) q.where('attendance_records.employee_id', Number(employee_id));
  if (department_id) q.where('employees.department_id', Number(department_id));
  if (status) q.where('attendance_records.attendance_status', String(status));

  const records = await q.orderBy('attendance_records.attendance_date', 'desc').orderBy('attendance_records.check_in_time', 'desc').limit(500);
  res.json({ records });
});

// Admin: Correction Requests
router.get('/admin/corrections', authenticate, requireAdmin, async (_req, res) => {
  const requests = await db('attendance_correction_requests')
    .join('employees', 'attendance_correction_requests.employee_id', 'employees.id')
    .select('attendance_correction_requests.*', 'employees.employee_code', 'employees.name as employee_name')
    .orderBy('attendance_correction_requests.created_at', 'desc');
  res.json({ requests });
});

router.put('/admin/corrections/:id', authenticate, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const { status, review_notes } = req.body;
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status must be approved or rejected' });
  }
  const reqRow = await db('attendance_correction_requests').where({ id }).first();
  if (!reqRow) return res.status(404).json({ error: 'Correction request not found' });

  await db('attendance_correction_requests').where({ id }).update({
    status,
    review_notes: review_notes || null,
    reviewed_by: req.user!.id,
    reviewed_at: new Date().toISOString(),
  });

  if (status === 'approved') {
    const existing = await db('attendance_records')
      .where({ employee_id: reqRow.employee_id, attendance_date: reqRow.attendance_date })
      .first();
    if (existing) {
      await db('attendance_records').where({ id: existing.id }).update({
        check_in_time: reqRow.requested_check_in || existing.check_in_time,
        check_out_time: reqRow.requested_check_out || existing.check_out_time,
        location_status: 'manual_override',
        attendance_status: 'present',
        notes: `Approved correction: ${reqRow.reason}`,
      });
    } else {
      await db('attendance_records').insert({
        employee_id: reqRow.employee_id,
        attendance_date: reqRow.attendance_date,
        check_in_time: reqRow.requested_check_in || `${reqRow.attendance_date}T10:00:00.000Z`,
        check_out_time: reqRow.requested_check_out || null,
        location_status: 'manual_override',
        attendance_status: 'present',
        notes: `Approved correction: ${reqRow.reason}`,
      });
    }
  }

  await logAudit({
    actorType: 'admin',
    actorId: req.user!.id,
    action: `CORRECTION_${status.toUpperCase()}`,
    entityType: 'attendance_correction_request',
    entityId: id,
    ipAddress: req.ip,
  });

  res.json({ message: `Correction request ${status}` });
});

// Admin: Attendance Timing Settings (Global / Department / Employee)
router.get('/admin/settings', authenticate, requireAdmin, async (_req, res) => {
  const settings = await db('attendance_settings')
    .leftJoin('departments', 'attendance_settings.department_id', 'departments.id')
    .leftJoin('employees', 'attendance_settings.employee_id', 'employees.id')
    .select(
      'attendance_settings.*',
      'departments.name as department_name',
      'employees.name as employee_name',
      'employees.employee_code'
    )
    .orderBy('attendance_settings.id', 'asc');
  res.json({ settings });
});

router.post('/admin/settings', authenticate, requireAdmin, async (req, res) => {
  const {
    id,
    scope_type = 'global',
    department_id = null,
    employee_id = null,
    first_checkin_time = '10:00:00',
    last_checkin_time = '10:05:00',
    grace_period_minutes = 0,
    late_rule = 'mark_late',
    office_start_time = '10:00:00',
    office_end_time = '18:00:00',
    full_day_hours = 8,
    half_day_hours = 4,
    overtime_after_hours = 8.5,
    break_duration_minutes = 60,
    weekly_working_days = 'Mon,Tue,Wed,Thu,Fri',
    require_gps = true,
    max_gps_accuracy_meters = 150,
  } = req.body;

  const payload = {
    scope_type,
    department_id: scope_type === 'department' ? Number(department_id) : null,
    employee_id: scope_type === 'employee' ? Number(employee_id) : null,
    first_checkin_time: first_checkin_time.length === 5 ? `${first_checkin_time}:00` : first_checkin_time,
    last_checkin_time: last_checkin_time.length === 5 ? `${last_checkin_time}:00` : last_checkin_time,
    grace_period_minutes: Number(grace_period_minutes),
    late_rule,
    office_start_time: office_start_time.length === 5 ? `${office_start_time}:00` : office_start_time,
    office_end_time: office_end_time.length === 5 ? `${office_end_time}:00` : office_end_time,
    full_day_hours: Number(full_day_hours),
    half_day_hours: Number(half_day_hours),
    overtime_after_hours: Number(overtime_after_hours),
    break_duration_minutes: Number(break_duration_minutes),
    weekly_working_days,
    require_gps: Boolean(require_gps),
    max_gps_accuracy_meters: Number(max_gps_accuracy_meters),
    updated_at: toSqlDateTime(),
  };

  if (id) {
    await db('attendance_settings').where({ id: Number(id) }).update(payload);
    return res.json({ message: 'Attendance settings updated' });
  }

  // Upsert by scope
  const existing = await db('attendance_settings')
    .where({
      scope_type: payload.scope_type,
      department_id: payload.department_id,
      employee_id: payload.employee_id,
    })
    .first();

  if (existing) {
    await db('attendance_settings').where({ id: existing.id }).update(payload);
    return res.json({ message: 'Attendance settings updated' });
  }

  const [newId] = await db('attendance_settings').insert(payload);
  res.status(201).json({ id: newId, message: 'Attendance settings saved' });
});

// Admin: Office Locations (GPS Geofencing)
router.get('/admin/offices', authenticate, requireAdmin, async (_req, res) => {
  const offices = await db('office_locations').orderBy('is_primary', 'desc');
  res.json({ offices });
});

router.post('/admin/offices', authenticate, requireAdmin, async (req, res) => {
  const { name, address, latitude, longitude, radius_meters = 100, is_primary = true } = req.body;
  if (!name || !address || latitude === undefined || longitude === undefined) {
    return res.status(400).json({ error: 'Office name, address, latitude, and longitude are required' });
  }
  if (is_primary) {
    await db('office_locations').update({ is_primary: false });
  }
  const [id] = await db('office_locations').insert({
    name,
    address,
    latitude: Number(latitude),
    longitude: Number(longitude),
    radius_meters: Number(radius_meters),
    is_primary: Boolean(is_primary),
    is_active: true,
  });
  const office = await db('office_locations').where({ id }).first();
  res.status(201).json({ office });
});

router.put('/admin/offices/:id', authenticate, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const { name, address, latitude, longitude, radius_meters, is_primary, is_active } = req.body;
  if (is_primary) {
    await db('office_locations').update({ is_primary: false });
  }
  await db('office_locations').where({ id }).update({
    ...(name !== undefined && { name }),
    ...(address !== undefined && { address }),
    ...(latitude !== undefined && { latitude: Number(latitude) }),
    ...(longitude !== undefined && { longitude: Number(longitude) }),
    ...(radius_meters !== undefined && { radius_meters: Number(radius_meters) }),
    ...(is_primary !== undefined && { is_primary: Boolean(is_primary) }),
    ...(is_active !== undefined && { is_active: Boolean(is_active) }),
    updated_at: toSqlDateTime(),
  });
  const office = await db('office_locations').where({ id }).first();
  res.json({ office });
});

export default router;
