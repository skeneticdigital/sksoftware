import { Router } from 'express';
import db, { toSqlDateTime } from '../config/db.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { uploadCompanyLogo } from '../config/upload.js';
import { logAudit } from '../services/audit.js';

const router = Router();

router.get('/company', authenticate, async (_req, res) => {
  const hasCol = await db.schema.hasColumn('company_settings', 'employee_visible_modules');
  if (!hasCol) {
    await db.schema.alterTable('company_settings', (t) => {
      t.text('employee_visible_modules').nullable();
    });
  }
  const settings = await db('company_settings').first();
  res.json({ settings: settings || null });
});

router.put('/company', authenticate, requireAdmin, uploadCompanyLogo.single('company_logo'), async (req, res) => {
  const hasCol = await db.schema.hasColumn('company_settings', 'employee_visible_modules');
  if (!hasCol) {
    await db.schema.alterTable('company_settings', (t) => {
      t.text('employee_visible_modules').nullable();
    });
  }
  const existing = await db('company_settings').first();
  const payload: Record<string, any> = {
    updated_at: toSqlDateTime(),
  };

  const fields = [
    'company_name',
    'company_address',
    'weekly_holidays',
    'default_exam_violation_action',
    'employee_visible_modules',
  ];
  for (const f of fields) {
    if (req.body[f] !== undefined) payload[f] = req.body[f];
  }
  if (req.body.annual_leave_quota !== undefined) payload.annual_leave_quota = Number(req.body.annual_leave_quota);
  if (req.body.default_exam_allowed_violations !== undefined) {
    payload.default_exam_allowed_violations = Number(req.body.default_exam_allowed_violations);
  }
  if (req.body.email_notifications_enabled !== undefined) {
    payload.email_notifications_enabled = req.body.email_notifications_enabled === 'true' || req.body.email_notifications_enabled === true;
  }
  if (req.body.in_app_notifications_enabled !== undefined) {
    payload.in_app_notifications_enabled = req.body.in_app_notifications_enabled === 'true' || req.body.in_app_notifications_enabled === true;
  }
  if (req.file) {
    payload.company_logo = `/uploads/company/${req.file.filename}`;
  }

  if (existing) {
    await db('company_settings').where({ id: existing.id }).update(payload);
  } else {
    await db('company_settings').insert(payload);
  }

  await logAudit({
    actorType: 'admin',
    actorId: req.user!.id,
    action: 'UPDATE_COMPANY_SETTINGS',
    entityType: 'company_settings',
    ipAddress: req.ip,
  });

  const updated = await db('company_settings').first();
  res.json({ settings: updated, message: 'Company settings updated' });
});

router.get('/audit-logs', authenticate, requireAdmin, async (_req, res) => {
  const logs = await db('audit_logs').orderBy('created_at', 'desc').limit(100);
  res.json({ logs });
});

export default router;
