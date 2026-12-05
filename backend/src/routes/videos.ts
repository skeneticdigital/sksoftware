import { Router } from 'express';
import db, { toSqlDateTime } from '../config/db.js';
import { authenticate, requireAdmin, requireEmployee } from '../middleware/auth.js';

const router = Router();

let videoTablesReady = false;
async function ensureVideoTables() {
  if (videoTablesReady) return;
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
      t.integer('watched_seconds').notNullable().defaultTo(0);
      t.datetime('completed_at').nullable();
      t.timestamp('updated_at').defaultTo(db.fn.now());
      t.unique(['video_id', 'employee_id']);
    });
  } else {
    const hasWatched = await db.schema.hasColumn('employee_video_progress', 'watched_seconds');
    if (!hasWatched) {
      await db.schema.alterTable('employee_video_progress', (t) => {
        t.integer('watched_seconds').notNullable().defaultTo(0);
      });
    }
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
  videoTablesReady = true;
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

// Auto-detect video duration (minutes) & title from YouTube URL (Innertube API + HTML fallback)
router.post('/admin/fetch-duration', authenticate, requireAdmin, async (req, res) => {
  const url = String(req.body.video_url || '').trim();
  if (!url) return res.status(400).json({ error: 'Video URL is required' });

  try {
    const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    if (ytMatch) {
      const videoId = ytMatch[1];

      // 1. Primary: YouTube Innertube Player API (works reliably from cloud servers)
      try {
        const apiResp = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            videoId,
            context: {
              client: {
                clientName: 'ANDROID',
                clientVersion: '19.09.37',
                androidSdkVersion: 30,
                hl: 'en',
                gl: 'US',
              },
            },
          }),
        });
        const json: any = await apiResp.json();
        const details = json?.videoDetails;
        if (details?.lengthSeconds && Number(details.lengthSeconds) > 0) {
          const seconds = Number(details.lengthSeconds);
          const minutes = Math.max(1, Math.round(seconds / 60));
          return res.json({
            duration_minutes: minutes,
            duration_seconds: seconds,
            title: details.title || undefined,
            message: `Detected duration: ${minutes} minutes`,
          });
        }
      } catch {
        // fall through to HTML fallback
      }

      // 2. Fallback: Watch page HTML regex
      const resp = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      const html = await resp.text();
      const lenMatch = html.match(/"lengthSeconds":"(\d+)"/);
      const titleMatch = html.match(/<title>(.*?) - YouTube<\/title>/);
      if (lenMatch) {
        const seconds = Number(lenMatch[1]);
        const minutes = Math.max(1, Math.round(seconds / 60));
        return res.json({
          duration_minutes: minutes,
          duration_seconds: seconds,
          title: titleMatch ? titleMatch[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"') : undefined,
          message: `Detected duration: ${minutes} minutes`,
        });
      }
    }
    return res.status(404).json({ error: 'Could not auto-detect duration from this URL. Please enter minutes manually.' });
  } catch {
    return res.status(500).json({ error: 'Failed to inspect video URL' });
  }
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
    const watchedSec = Number(p?.watched_seconds || 0);
    const totalSec = Number(v.duration_minutes || 1) * 60;
    const effectiveSec = p?.status === 'completed' ? Math.max(watchedSec, totalSec) : watchedSec;
    return {
      ...v,
      status: p?.status || 'not_started',
      watched_seconds: effectiveSec,
      watched_minutes: Math.round((effectiveSec / 60) * 10) / 10,
      completed_at: p?.completed_at || null,
    };
  });

  const totalMinutes = items.reduce((sum, v) => sum + Number(v.duration_minutes || 0), 0);
  const totalWatchedSeconds = items.reduce((sum, v) => sum + Number(v.watched_seconds || 0), 0);
  const watchedMinutes = Math.min(totalMinutes, Math.round(totalWatchedSeconds / 60));
  const completedCount = items.filter((v) => v.status === 'completed').length;

  res.json({
    videos: items,
    watchedMinutes,
    totalMinutes,
    completedCount,
    totalVideos: items.length,
  });
});

// Automatic watch-time & status sync from in-app player
router.put('/my-videos/:videoId/progress', authenticate, requireEmployee, async (req, res) => {
  await ensureVideoTables();
  const videoId = Number(req.params.videoId);
  const watchedSeconds = Math.max(0, Math.floor(Number(req.body.watched_seconds || 0)));
  const video = await db('training_videos').where({ id: videoId }).first();
  if (!video) return res.status(404).json({ error: 'Video not found' });

  const totalSec = Math.max(60, Number(video.duration_minutes || 1) * 60);
  const existing = await db('employee_video_progress')
    .where({ video_id: videoId, employee_id: req.user!.id })
    .first();

  const bestWatched = Math.max(Number(existing?.watched_seconds || 0), watchedSeconds);
  const isCompleted = Boolean(req.body.ended) || bestWatched >= totalSec * 0.9 || existing?.status === 'completed';
  const nextStatus = isCompleted ? 'completed' : bestWatched > 0 ? 'in_progress' : 'not_started';

  const payload = {
    status: nextStatus,
    watched_seconds: isCompleted ? Math.max(bestWatched, totalSec) : bestWatched,
    completed_at: isCompleted ? (existing?.completed_at || toSqlDateTime()) : null,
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

  res.json({ status: nextStatus, watched_seconds: payload.watched_seconds });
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
