import { Router } from 'express';
import db, { toSqlDateTime } from '../config/db.js';
import { authenticate, requireAdmin, requireEmployee } from '../middleware/auth.js';

const router = Router();

async function ensureVideoTables() {
  if (!(await db.schema.hasTable('training_videos'))) {
    await db.schema.createTable('training_videos', (t) => {
      t.increments('id').primary();
      t.string('title', 255).notNullable();
      t.text('description').nullable();
      t.string('video_url', 500).nullable();
      t.integer('duration_minutes').notNullable().defaultTo(20);
      t.string('category', 100).notNullable().defaultTo('General');
      t.integer('created_by').unsigned().nullable();
      t.timestamps(true, true);
    });
  }
  if (!(await db.schema.hasTable('employee_video_progress'))) {
    await db.schema.createTable('employee_video_progress', (t) => {
      t.increments('id').primary();
      t.integer('video_id').unsigned().notNullable().references('id').inTable('training_videos').onDelete('CASCADE');
      t.integer('employee_id').unsigned().notNullable().references('id').inTable('employees').onDelete('CASCADE');
      t.string('status', 25).notNullable().defaultTo('not_started'); // not_started | in_progress | completed
      t.datetime('completed_at').nullable();
      t.timestamp('updated_at').defaultTo(db.fn.now());
      t.unique(['video_id', 'employee_id']);
    });
  }

  // Seed default training videos if empty
  const countRow = await db('training_videos').count('id as c').first();
  if (Number(countRow?.c || 0) === 0) {
    await db('training_videos').insert([
      { title: 'Company Onboarding & Culture', description: 'Welcome to ITS and core workplace values.', duration_minutes: 20, category: 'Onboarding' },
      { title: 'Attendance & GPS Check-In Guide', description: 'How to mark daily attendance and maintain streaks.', duration_minutes: 15, category: 'Operations' },
      { title: 'Security & Data Privacy Basics', description: 'Handling company and customer data securely.', duration_minutes: 25, category: 'Security' },
      { title: 'Productivity & Task Workflows', description: 'Managing tasks, deadlines, and daily goals.', duration_minutes: 30, category: 'Productivity' },
      { title: 'Team Communication Best Practices', description: 'Effective collaboration across teams.', duration_minutes: 20, category: 'Communication' },
    ]);
  }
}

// ================= ADMIN ROUTES =================

router.get('/admin', authenticate, requireAdmin, async (_req, res) => {
  await ensureVideoTables();
  const videos = await db('training_videos').orderBy('id', 'asc');
  const progress = await db('employee_video_progress').select('*');
  const employees = await db('employees').whereNot({ status: 'inactive' }).select('id', 'employee_code', 'name');

  const totalMinutes = videos.reduce((sum, v) => sum + Number(v.duration_minutes || 0), 0);

  const employeeSummary = employees.map((emp) => {
    const empProg = progress.filter((p) => p.employee_id === emp.id && p.status === 'completed');
    const completedIds = new Set(empProg.map((p) => p.video_id));
    const watchedMinutes = videos
      .filter((v) => completedIds.has(v.id))
      .reduce((sum, v) => sum + Number(v.duration_minutes || 0), 0);
    return {
      ...emp,
      completedCount: completedIds.size,
      totalVideos: videos.length,
      watchedMinutes,
      totalMinutes,
    };
  });

  res.json({ videos, totalMinutes, totalVideos: videos.length, employeeSummary });
});

router.post('/admin', authenticate, requireAdmin, async (req, res) => {
  await ensureVideoTables();
  const { title, description, video_url, duration_minutes = 20, category = 'General' } = req.body;
  if (!title || Number(duration_minutes) <= 0) {
    return res.status(400).json({ error: 'Video title and positive duration (minutes) are required' });
  }
  const [id] = await db('training_videos').insert({
    title: String(title).trim(),
    description: description || null,
    video_url: video_url || null,
    duration_minutes: Number(duration_minutes),
    category: String(category || 'General').trim(),
    created_by: req.user!.id,
  });
  const video = await db('training_videos').where({ id }).first();
  res.status(201).json({ video });
});

router.delete('/admin/:id', authenticate, requireAdmin, async (req, res) => {
  await ensureVideoTables();
  await db('training_videos').where({ id: Number(req.params.id) }).del();
  res.json({ message: 'Video deleted' });
});

// ================= EMPLOYEE ROUTES =================

router.get('/my-videos', authenticate, requireEmployee, async (req, res) => {
  await ensureVideoTables();
  const videos = await db('training_videos').orderBy('id', 'asc');
  const progress = await db('employee_video_progress').where({ employee_id: req.user!.id });
  const progMap = new Map(progress.map((p) => [p.video_id, p]));

  const items = videos.map((v) => {
    const p = progMap.get(v.id);
    return {
      ...v,
      status: p?.status || 'not_started',
      completed_at: p?.completed_at || null,
    };
  });

  const totalMinutes = items.reduce((sum, v) => sum + Number(v.duration_minutes || 0), 0);
  const watchedMinutes = items
    .filter((v) => v.status === 'completed')
    .reduce((sum, v) => sum + Number(v.duration_minutes || 0), 0);
  const completedCount = items.filter((v) => v.status === 'completed').length;

  res.json({
    videos: items,
    watchedMinutes,
    totalMinutes,
    completedCount,
    totalVideos: items.length,
  });
});

router.put('/my-videos/:videoId', authenticate, requireEmployee, async (req, res) => {
  await ensureVideoTables();
  const videoId = Number(req.params.videoId);
  const { status } = req.body;
  const allowed = ['not_started', 'in_progress', 'completed'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const existing = await db('employee_video_progress')
    .where({ video_id: videoId, employee_id: req.user!.id })
    .first();

  const payload = {
    status,
    completed_at: status === 'completed' ? toSqlDateTime() : null,
    updated_at: toSqlDateTime(),
  };

  if (existing) {
    await db('employee_video_progress').where({ id: existing.id }).update(payload);
  } else {
    await db('employee_video_progress').insert({
      video_id: videoId,
      employee_id: req.user!.id,
      ...payload,
    });
  }

  res.json({ message: 'Video status updated', status });
});

export default router;
