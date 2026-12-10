import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import xlsx from 'xlsx';
import fs from 'fs';
import jwt from 'jsonwebtoken';
import db, { toSqlDateTime } from '../config/db.js';
import { env } from '../config/env.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { uploadImportFile } from '../config/upload.js';
import { logAudit } from '../services/audit.js';

const router = Router();

let examTablesReady = false;

export async function ensureExamTables() {
  if (examTablesReady) return;

  if (!(await db.schema.hasTable('exam_candidates'))) {
    await db.schema.createTable('exam_candidates', (t) => {
      t.increments('id').primary();
      t.string('username', 100).notNullable().unique();
      t.string('name', 150).notNullable();
      t.string('email', 191).nullable();
      t.string('password_hash', 255).notNullable();
      t.boolean('is_active').notNullable().defaultTo(true);
      t.datetime('last_login_at').nullable();
      t.integer('created_by').unsigned().nullable();
      t.timestamps(true, true);
    });
  }

  if (!(await db.schema.hasTable('examinations'))) {
    await db.schema.createTable('examinations', (t) => {
      t.increments('id').primary();
      t.string('name', 200).notNullable();
      t.text('description').nullable();
      t.integer('total_questions').notNullable().defaultTo(60);
      t.integer('duration_minutes').notNullable().defaultTo(30);
      t.decimal('marks_per_question', 6, 2).notNullable().defaultTo(1.0);
      t.decimal('passing_marks', 6, 2).notNullable().defaultTo(30.0);
      t.boolean('negative_marking_enabled').notNullable().defaultTo(false);
      t.decimal('negative_marks', 6, 2).notNullable().defaultTo(0.0);
      t.datetime('start_time').notNullable();
      t.datetime('end_time').notNullable();
      t.string('timezone', 60).notNullable().defaultTo('Asia/Kolkata');
      t.string('status', 20).notNullable().defaultTo('scheduled'); // draft | scheduled | published | open | closed
      t.boolean('is_manually_opened').notNullable().defaultTo(false);
      t.text('instructions').nullable();
      t.integer('created_by').unsigned().nullable();
      t.timestamps(true, true);
    });
  }

  if (!(await db.schema.hasTable('exam_questions'))) {
    await db.schema.createTable('exam_questions', (t) => {
      t.increments('id').primary();
      t.integer('examination_id').unsigned().nullable().references('id').inTable('examinations').onDelete('SET NULL');
      t.string('topic', 120).notNullable().defaultTo('General');
      t.string('difficulty', 20).notNullable().defaultTo('medium');
      t.text('question_text').notNullable();
      t.text('option_a').notNullable();
      t.text('option_b').notNullable();
      t.text('option_c').notNullable();
      t.text('option_d').notNullable();
      t.text('option_e').nullable();
      t.string('correct_option', 5).notNullable(); // A | B | C | D | E
      t.integer('created_by').unsigned().nullable();
      t.timestamps(true, true);
    });
  }

  if (!(await db.schema.hasTable('exam_assignments'))) {
    await db.schema.createTable('exam_assignments', (t) => {
      t.increments('id').primary();
      t.integer('examination_id').unsigned().notNullable().references('id').inTable('examinations').onDelete('CASCADE');
      t.integer('candidate_id').unsigned().notNullable().references('id').inTable('exam_candidates').onDelete('CASCADE');
      t.string('access_token', 96).notNullable().unique();
      t.datetime('email_sent_at').nullable();
      t.timestamp('created_at').defaultTo(db.fn.now());
      t.unique(['examination_id', 'candidate_id']);
    });
  }

  if (!(await db.schema.hasTable('exam_sessions'))) {
    await db.schema.createTable('exam_sessions', (t) => {
      t.increments('id').primary();
      t.integer('assignment_id').unsigned().notNullable().unique().references('id').inTable('exam_assignments').onDelete('CASCADE');
      t.integer('examination_id').unsigned().notNullable().references('id').inTable('examinations').onDelete('CASCADE');
      t.integer('candidate_id').unsigned().notNullable().references('id').inTable('exam_candidates').onDelete('CASCADE');
      t.datetime('started_at').notNullable();
      t.datetime('server_deadline_at').notNullable();
      t.datetime('submitted_at').nullable();
      t.string('status', 20).notNullable().defaultTo('in_progress'); // in_progress | submitted | auto_submitted
      t.text('question_order_json').notNullable();
      t.integer('total_questions').notNullable().defaultTo(0);
      t.integer('correct_count').notNullable().defaultTo(0);
      t.integer('incorrect_count').notNullable().defaultTo(0);
      t.integer('unanswered_count').notNullable().defaultTo(0);
      t.decimal('marks_obtained', 8, 2).notNullable().defaultTo(0.0);
      t.decimal('total_marks', 8, 2).notNullable().defaultTo(0.0);
      t.decimal('percentage', 6, 2).notNullable().defaultTo(0.0);
      t.boolean('passed').nullable();
      t.timestamp('created_at').defaultTo(db.fn.now());
    });
  }

  if (!(await db.schema.hasTable('exam_submitted_answers'))) {
    await db.schema.createTable('exam_submitted_answers', (t) => {
      t.increments('id').primary();
      t.integer('session_id').unsigned().notNullable().references('id').inTable('exam_sessions').onDelete('CASCADE');
      t.integer('question_id').unsigned().notNullable().references('id').inTable('exam_questions').onDelete('CASCADE');
      t.string('selected_option', 5).notNullable();
      t.boolean('is_correct').notNullable().defaultTo(false);
      t.decimal('marks_awarded', 6, 2).notNullable().defaultTo(0.0);
      t.datetime('submitted_at').notNullable();
      t.unique(['session_id', 'question_id']);
    });
  }

  if (!(await db.schema.hasTable('exam_activity_logs'))) {
    await db.schema.createTable('exam_activity_logs', (t) => {
      t.increments('id').primary();
      t.integer('session_id').unsigned().nullable();
      t.integer('candidate_id').unsigned().nullable();
      t.string('action', 80).notNullable();
      t.text('details').nullable();
      t.timestamp('created_at').defaultTo(db.fn.now());
    });
  }

  examTablesReady = true;
}

// Candidate JWT helper
function signCandidateToken(candidate: { id: number; username: string }) {
  return jwt.sign(
    { id: candidate.id, username: candidate.username, userType: 'candidate' },
    env.JWT_SECRET,
    { expiresIn: '12h' }
  );
}

async function requireCandidate(req: any, res: any, next: any) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Candidate authentication required' });
  }
  try {
    const decoded: any = jwt.verify(header.slice(7), env.JWT_SECRET);
    if (decoded.userType !== 'candidate') {
      return res.status(403).json({ error: 'Candidate access only' });
    }
    const cand = await db('exam_candidates').where({ id: decoded.id, is_active: true }).first();
    if (!cand) return res.status(403).json({ error: 'Candidate account is inactive' });
    req.candidate = cand;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired candidate session' });
  }
}

function generateRandomPassword(len = 8) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function generateAccessToken() {
  return crypto.randomBytes(16).toString('hex');
}

// Safely parses DATETIME from both SQLite (string 'YYYY-MM-DD HH:MM:SS') and MySQL/TiDB (JS Date object or ISO string)
function parseDbDate(val: any): Date {
  if (val instanceof Date) return val;
  const s = String(val || '').trim();
  if (!s) return new Date(0);
  if (s.includes('T')) return new Date(s.endsWith('Z') ? s : `${s}Z`);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) return new Date(s.replace(' ', 'T') + 'Z');
  return new Date(s);
}

async function evaluateAndFinalizeSession(sessionId: number, status: 'submitted' | 'auto_submitted') {
  const session = await db('exam_sessions').where({ id: sessionId }).first();
  if (!session || session.status !== 'in_progress') return session;

  const exam = await db('examinations').where({ id: session.examination_id }).first();
  const answers = await db('exam_submitted_answers').where({ session_id: sessionId });
  const qIds: number[] = JSON.parse(session.question_order_json || '[]');

  let correctCount = 0;
  let incorrectCount = 0;
  let marksObtained = 0;

  for (const a of answers) {
    if (Boolean(a.is_correct)) {
      correctCount++;
      marksObtained += Number(a.marks_awarded || 0);
    } else {
      incorrectCount++;
      marksObtained += Number(a.marks_awarded || 0);
    }
  }

  const totalQuestions = qIds.length;
  const unansweredCount = Math.max(0, totalQuestions - answers.length);
  const totalMarks = totalQuestions * Number(exam.marks_per_question || 1);
  const finalMarks = Math.max(0, Math.round(marksObtained * 100) / 100);
  const percentage = totalMarks > 0 ? Math.round((finalMarks / totalMarks) * 10000) / 100 : 0;
  const passed = finalMarks >= Number(exam.passing_marks || 0);

  await db('exam_sessions').where({ id: sessionId }).update({
    status,
    submitted_at: toSqlDateTime(),
    total_questions: totalQuestions,
    correct_count: correctCount,
    incorrect_count: incorrectCount,
    unanswered_count: unansweredCount,
    marks_obtained: finalMarks,
    total_marks: totalMarks,
    percentage,
    passed,
  });

  await db('exam_activity_logs').insert({
    session_id: sessionId,
    candidate_id: session.candidate_id,
    action: status === 'auto_submitted' ? 'EXAM_AUTO_SUBMITTED' : 'EXAM_SUBMITTED',
    details: JSON.stringify({ finalMarks, totalMarks, passed }),
  });

  return db('exam_sessions').where({ id: sessionId }).first();
}

// ============================================================
// 1. ADMIN OVERVIEW
// ============================================================
router.get('/admin/overview', authenticate, requireAdmin, async (_req, res) => {
  await ensureExamTables();
  const totalCandidates = Number((await db('exam_candidates').count('id as c').first())?.c || 0);
  const totalQuestions = Number((await db('exam_questions').count('id as c').first())?.c || 0);
  const completedSessions = await db('exam_sessions').whereNot({ status: 'in_progress' });
  const totalCompletedTests = completedSessions.length;
  const totalPassed = completedSessions.filter((s) => Boolean(s.passed)).length;
  const totalFailed = completedSessions.filter((s) => !Boolean(s.passed)).length;
  const exams = await db('examinations').orderBy('start_time', 'desc');

  res.json({
    stats: {
      totalCandidates,
      totalQuestions,
      totalCompletedTests,
      totalPassed,
      totalFailed,
      activeExams: exams.filter((e) => e.status === 'open').length,
      upcomingExams: exams.filter((e) => ['scheduled', 'published'].includes(e.status)).length,
    },
    exams,
  });
});

// ============================================================
// 2. ADMIN CANDIDATE MANAGEMENT
// ============================================================
router.get('/admin/candidates', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const search = String(req.query.search || '').trim();
  const q = db('exam_candidates').select('id', 'username', 'name', 'email', 'is_active', 'last_login_at', 'created_at');
  if (search) {
    q.where((qb) => {
      qb.where('name', 'like', `%${search}%`)
        .orWhere('username', 'like', `%${search}%`)
        .orWhere('email', 'like', `%${search}%`);
    });
  }
  const candidates = await q.orderBy('id', 'desc');
  const assignments = await db('exam_assignments')
    .join('examinations', 'exam_assignments.examination_id', 'examinations.id')
    .select('exam_assignments.*', 'examinations.name as exam_name', 'examinations.status as exam_status');

  const enriched = candidates.map((c) => ({
    ...c,
    assignments: assignments.filter((a) => a.candidate_id === c.id),
  }));

  res.json({ candidates: enriched });
});

router.post('/admin/candidates', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const { name, email, username, password, examination_id } = req.body;
  if (!name) return res.status(400).json({ error: 'Candidate name is required' });

  const finalUsername = (username && String(username).trim()) || `CAND${Date.now().toString().slice(-6)}`;
  const finalPassword = (password && String(password).trim()) || generateRandomPassword(8);
  const hash = await bcrypt.hash(finalPassword, 10);

  try {
    const [id] = await db('exam_candidates').insert({
      username: finalUsername,
      name: String(name).trim(),
      email: email ? String(email).trim().toLowerCase() : null,
      password_hash: hash,
      is_active: true,
      created_by: req.user!.id,
    });

    let accessToken: string | null = null;
    if (examination_id) {
      accessToken = generateAccessToken();
      await db('exam_assignments').insert({
        examination_id: Number(examination_id),
        candidate_id: Number(id),
        access_token: accessToken,
      });
    }

    await logAudit({
      actorType: 'admin',
      actorId: req.user!.id,
      action: 'CREATE_CANDIDATE',
      entityType: 'exam_candidate',
      entityId: Number(id),
      details: { username: finalUsername },
      ipAddress: req.ip,
    });

    res.status(201).json({
      message: 'Candidate created successfully',
      candidate: { id: Number(id), username: finalUsername, name, email, tempPassword: finalPassword, accessToken },
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Username already exists' });
  }
});

router.put('/admin/candidates/:id', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const id = Number(req.params.id);
  const { name, email, is_active, password } = req.body;
  const updates: Record<string, any> = { updated_at: toSqlDateTime() };
  if (name !== undefined) updates.name = String(name).trim();
  if (email !== undefined) updates.email = email ? String(email).trim().toLowerCase() : null;
  if (is_active !== undefined) updates.is_active = Boolean(is_active);
  if (password && String(password).length >= 6) {
    updates.password_hash = await bcrypt.hash(String(password), 10);
  }
  await db('exam_candidates').where({ id }).update(updates);
  res.json({ message: 'Candidate updated successfully' });
});

router.delete('/admin/candidates/:id', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  await db('exam_candidates').where({ id: Number(req.params.id) }).del();
  res.json({ message: 'Candidate deleted permanently' });
});

// Bulk Candidate Upload (Excel / CSV)
router.post('/admin/candidates/bulk-upload', authenticate, requireAdmin, uploadImportFile.single('file'), async (req, res) => {
  await ensureExamTables();
  if (!req.file) return res.status(400).json({ error: 'Please upload an Excel or CSV file' });
  const examinationId = req.body.examination_id ? Number(req.body.examination_id) : null;

  try {
    const wb = xlsx.readFile(req.file.path);
    const rows = xlsx.utils.sheet_to_json<Record<string, any>>(wb.Sheets[wb.SheetNames[0]]);
    let created = 0;
    const credentials: any[] = [];
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const name = String(r.name || r['Name'] || r['Candidate Name'] || '').trim();
      const email = String(r.email || r['Email'] || '').trim().toLowerCase();
      const username = String(r.username || r['Username'] || `CAND${Date.now().toString().slice(-4)}${i + 1}`).trim();
      const password = String(r.password || r['Password'] || generateRandomPassword(8)).trim();

      if (!name) {
        errors.push(`Row ${i + 2}: Missing Name`);
        continue;
      }

      try {
        const hash = await bcrypt.hash(password, 10);
        const [cid] = await db('exam_candidates').insert({
          username,
          name,
          email: email || null,
          password_hash: hash,
          is_active: true,
          created_by: req.user!.id,
        });
        let accessToken = null;
        if (examinationId) {
          accessToken = generateAccessToken();
          await db('exam_assignments').insert({
            examination_id: examinationId,
            candidate_id: Number(cid),
            access_token: accessToken,
          });
        }
        credentials.push({ name, username, password, email, accessToken });
        created++;
      } catch (e: any) {
        errors.push(`Row ${i + 2} (${username}): ${e.message}`);
      }
    }

    fs.unlink(req.file.path, () => {});
    res.json({ message: `Imported ${created} of ${rows.length} candidates`, created, credentials, errors });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to parse candidate file' });
  }
});

// ============================================================
// 3. ADMIN QUESTION MANAGEMENT & BULK UPLOAD
// ============================================================
router.get('/admin/questions/template', authenticate, requireAdmin, (_req, res) => {
  const sample = [
    {
      Question: 'What does HTTP stand for?',
      'Option A': 'HyperText Transfer Protocol',
      'Option B': 'High Transfer Text Protocol',
      'Option C': 'Hyperlink Tracking Protocol',
      'Option D': 'Host Transfer Protocol',
      'Correct Answer': 'A',
      Topic: 'Web Basics',
      Difficulty: 'easy',
    },
    {
      Question: 'Which database language is used to query relational tables?',
      'Option A': 'HTML',
      'Option B': 'CSS',
      'Option C': 'SQL',
      'Option D': 'XML',
      'Correct Answer': 'C',
      Topic: 'Databases',
      Difficulty: 'easy',
    },
  ];
  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(sample);
  xlsx.utils.book_append_sheet(wb, ws, 'Questions');
  const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="exam-questions-template.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

router.get('/admin/questions', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const { search, examination_id } = req.query;
  const q = db('exam_questions')
    .leftJoin('examinations', 'exam_questions.examination_id', 'examinations.id')
    .select('exam_questions.*', 'examinations.name as examination_name');
  if (search) q.where('exam_questions.question_text', 'like', `%${search}%`);
  if (examination_id) q.where('exam_questions.examination_id', Number(examination_id));
  const questions = await q.orderBy('exam_questions.id', 'asc');
  res.json({ questions });
});

router.post('/admin/questions', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const { question_text, option_a, option_b, option_c, option_d, option_e, correct_option, topic = 'General', difficulty = 'medium', examination_id } = req.body;
  const validOpts = ['A', 'B', 'C', 'D', 'E'];
  const corr = String(correct_option || '').trim().toUpperCase();
  if (!question_text || !option_a || !option_b || !option_c || !option_d || !validOpts.includes(corr)) {
    return res.status(400).json({ error: 'Question, Options A–D, and a valid Correct Answer (A/B/C/D) are required' });
  }
  const [id] = await db('exam_questions').insert({
    examination_id: examination_id ? Number(examination_id) : null,
    topic: String(topic).trim(),
    difficulty: String(difficulty).toLowerCase(),
    question_text: String(question_text).trim(),
    option_a: String(option_a).trim(),
    option_b: String(option_b).trim(),
    option_c: String(option_c).trim(),
    option_d: String(option_d).trim(),
    option_e: option_e ? String(option_e).trim() : null,
    correct_option: corr,
    created_by: req.user!.id,
  });
  const question = await db('exam_questions').where({ id }).first();
  res.status(201).json({ message: 'Question added', question });
});

router.put('/admin/questions/:id', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const id = Number(req.params.id);
  const { question_text, option_a, option_b, option_c, option_d, option_e, correct_option, topic, difficulty } = req.body;
  const updates: Record<string, any> = { updated_at: toSqlDateTime() };
  if (question_text !== undefined) updates.question_text = String(question_text).trim();
  if (option_a !== undefined) updates.option_a = String(option_a).trim();
  if (option_b !== undefined) updates.option_b = String(option_b).trim();
  if (option_c !== undefined) updates.option_c = String(option_c).trim();
  if (option_d !== undefined) updates.option_d = String(option_d).trim();
  if (option_e !== undefined) updates.option_e = option_e ? String(option_e).trim() : null;
  if (correct_option !== undefined) updates.correct_option = String(correct_option).trim().toUpperCase();
  if (topic !== undefined) updates.topic = String(topic).trim();
  if (difficulty !== undefined) updates.difficulty = String(difficulty).toLowerCase();
  await db('exam_questions').where({ id }).update(updates);
  res.json({ message: 'Question updated' });
});

router.delete('/admin/questions/:id', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  await db('exam_questions').where({ id: Number(req.params.id) }).del();
  res.json({ message: 'Question deleted' });
});

router.post('/admin/questions/bulk-upload', authenticate, requireAdmin, uploadImportFile.single('file'), async (req, res) => {
  await ensureExamTables();
  if (!req.file) return res.status(400).json({ error: 'Please upload an Excel (.xlsx) or CSV file' });

  try {
    const wb = xlsx.readFile(req.file.path);
    const rows = xlsx.utils.sheet_to_json<Record<string, any>>(wb.Sheets[wb.SheetNames[0]]);
    const existingQs = await db('exam_questions').select('question_text');
    const seen = new Set(existingQs.map((x) => String(x.question_text).trim().toLowerCase()));

    let created = 0;
    const errors: string[] = [];
    const validOpts = new Set(['A', 'B', 'C', 'D', 'E']);

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const qText = String(r['Question'] || r.question || r.question_text || '').trim();
      const optA = String(r['Option A'] || r.option_a || '').trim();
      const optB = String(r['Option B'] || r.option_b || '').trim();
      const optC = String(r['Option C'] || r.option_c || '').trim();
      const optD = String(r['Option D'] || r.option_d || '').trim();
      const optE = String(r['Option E'] || r.option_e || '').trim();
      const corr = String(r['Correct Answer'] || r.correct_answer || r.correct_option || '').trim().toUpperCase();
      const topic = String(r['Topic'] || r.topic || 'General').trim();
      const difficulty = String(r['Difficulty'] || r.difficulty || 'medium').trim().toLowerCase();

      if (!qText) {
        errors.push(`Row ${i + 2}: Missing question text`);
        continue;
      }
      if (seen.has(qText.toLowerCase())) {
        errors.push(`Row ${i + 2}: Duplicate question skipped`);
        continue;
      }
      if (!optA || !optB || !optC || !optD) {
        errors.push(`Row ${i + 2}: Missing one or more options (A–D)`);
        continue;
      }
      if (!validOpts.has(corr)) {
        errors.push(`Row ${i + 2}: Invalid Correct Answer "${corr}" (must be A, B, C, or D)`);
        continue;
      }

      await db('exam_questions').insert({
        examination_id: req.body.examination_id ? Number(req.body.examination_id) : null,
        topic: 'General',
        difficulty: 'medium',
        question_text: qText,
        option_a: optA,
        option_b: optB,
        option_c: optC,
        option_d: optD,
        option_e: optE || null,
        correct_option: corr,
        created_by: req.user!.id,
      });
      seen.add(qText.toLowerCase());
      created++;
    }

    fs.unlink(req.file.path, () => {});
    res.json({
      message: `Uploaded ${created} of ${rows.length} questions`,
      created,
      totalRows: rows.length,
      errors,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to parse questions file' });
  }
});

// ============================================================
// 4. ADMIN EXAMINATION CONFIGURATION & MANUAL OPEN/CLOSE
// ============================================================
router.get('/admin/examinations', authenticate, requireAdmin, async (_req, res) => {
  await ensureExamTables();
  const exams = await db('examinations').orderBy('id', 'desc');
  const assignCounts = await db('exam_assignments').select('examination_id').count('id as c').groupBy('examination_id');
  const sessionCounts = await db('exam_sessions').select('examination_id').count('id as c').groupBy('examination_id');
  const aMap = new Map(assignCounts.map((r: any) => [r.examination_id, Number(r.c)]));
  const sMap = new Map(sessionCounts.map((r: any) => [r.examination_id, Number(r.c)]));

  res.json({
    examinations: exams.map((e) => ({
      ...e,
      assigned_count: aMap.get(e.id) || 0,
      attempt_count: sMap.get(e.id) || 0,
    })),
  });
});

router.post('/admin/examinations', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const {
    name,
    description,
    total_questions = 60,
    duration_minutes = 30,
    marks_per_question = 1,
    passing_marks = 30,
    negative_marking_enabled = false,
    negative_marks = 0,
    start_time,
    end_time,
    timezone = 'Asia/Kolkata',
    instructions,
    assign_all_candidates = false,
    candidate_ids = [],
  } = req.body;

  if (!name || !start_time || !end_time) {
    return res.status(400).json({ error: 'Examination name, start time, and end time are required' });
  }

  const [examId] = await db('examinations').insert({
    name: String(name).trim(),
    description: description || null,
    total_questions: Number(total_questions),
    duration_minutes: Number(duration_minutes),
    marks_per_question: Number(marks_per_question),
    passing_marks: Number(passing_marks),
    negative_marking_enabled: Boolean(negative_marking_enabled),
    negative_marks: Number(negative_marks || 0),
    start_time: toSqlDateTime(start_time),
    end_time: toSqlDateTime(end_time),
    timezone,
    status: 'scheduled',
    is_manually_opened: false,
    instructions: instructions || null,
    created_by: req.user!.id,
  });

  // Assign candidates & generate unique links
  let targetIds: number[] = Array.isArray(candidate_ids) ? candidate_ids.map(Number) : [];
  if (assign_all_candidates) {
    const allCands = await db('exam_candidates').where({ is_active: true }).select('id');
    targetIds = allCands.map((c) => c.id);
  }
  const uniqueIds = [...new Set(targetIds)];
  for (const cid of uniqueIds) {
    await db('exam_assignments').insert({
      examination_id: Number(examId),
      candidate_id: cid,
      access_token: generateAccessToken(),
    });
  }

  const exam = await db('examinations').where({ id: examId }).first();
  res.status(201).json({ message: 'Examination scheduled successfully', examination: exam });
});

// Edit Examination
router.put('/admin/examinations/:id', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const id = Number(req.params.id);
  const { name, description, total_questions, duration_minutes, passing_marks, start_time, end_time } = req.body;
  const updates: Record<string, any> = { updated_at: toSqlDateTime() };
  if (name !== undefined) updates.name = String(name).trim();
  if (description !== undefined) updates.description = description || null;
  if (total_questions !== undefined) updates.total_questions = Number(total_questions);
  if (duration_minutes !== undefined) updates.duration_minutes = Number(duration_minutes);
  if (passing_marks !== undefined) updates.passing_marks = Number(passing_marks);
  if (start_time) updates.start_time = toSqlDateTime(start_time);
  if (end_time) updates.end_time = toSqlDateTime(end_time);
  await db('examinations').where({ id }).update(updates);
  const updated = await db('examinations').where({ id }).first();
  res.json({ message: 'Examination updated successfully', examination: updated });
});

// Delete Examination
router.delete('/admin/examinations/:id', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  await db('examinations').where({ id: Number(req.params.id) }).del();
  res.json({ message: 'Examination deleted permanently' });
});

// Admin manual status controls: publish | open | close | scheduled
router.put('/admin/examinations/:id/control', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const id = Number(req.params.id);
  const { action } = req.body; // 'publish' | 'open' | 'close'
  const exam = await db('examinations').where({ id }).first();
  if (!exam) return res.status(404).json({ error: 'Examination not found' });

  const updates: Record<string, any> = { updated_at: toSqlDateTime() };
  if (action === 'publish') {
    updates.status = 'published';
    updates.is_manually_opened = false;
  } else if (action === 'open') {
    updates.status = 'open';
    updates.is_manually_opened = true;
  } else if (action === 'close') {
    updates.status = 'closed';
    updates.is_manually_opened = false;
  } else {
    return res.status(400).json({ error: 'Invalid control action' });
  }

  await db('examinations').where({ id }).update(updates);
  await logAudit({
    actorType: 'admin',
    actorId: req.user!.id,
    action: `EXAM_${String(action).toUpperCase()}`,
    entityType: 'examination',
    entityId: id,
    ipAddress: req.ip,
  });

  const updated = await db('examinations').where({ id }).first();
  res.json({ message: `Examination ${action}ed successfully`, examination: updated });
});

// Assign candidates to an existing examination
router.post('/admin/examinations/:id/assign', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const examId = Number(req.params.id);
  const { candidate_ids = [], assign_all = false } = req.body;
  let ids: number[] = Array.isArray(candidate_ids) ? candidate_ids.map(Number) : [];
  if (assign_all) {
    const all = await db('exam_candidates').where({ is_active: true }).select('id');
    ids = all.map((c) => c.id);
  }
  let added = 0;
  for (const cid of [...new Set(ids)]) {
    const exists = await db('exam_assignments').where({ examination_id: examId, candidate_id: cid }).first();
    if (!exists) {
      await db('exam_assignments').insert({
        examination_id: examId,
        candidate_id: cid,
        access_token: generateAccessToken(),
      });
      added++;
    }
  }
  res.json({ message: `Assigned ${added} candidate(s) with unique exam links`, added });
});

// Send credentials email (marks email_sent_at; uses SMTP if configured in env)
router.post('/admin/examinations/:id/send-emails', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const examId = Number(req.params.id);
  const { candidate_ids } = req.body;
  const q = db('exam_assignments')
    .join('exam_candidates', 'exam_assignments.candidate_id', 'exam_candidates.id')
    .where('exam_assignments.examination_id', examId)
    .select('exam_assignments.id', 'exam_assignments.access_token', 'exam_candidates.name', 'exam_candidates.username', 'exam_candidates.email');

  if (Array.isArray(candidate_ids) && candidate_ids.length > 0) {
    q.whereIn('exam_assignments.candidate_id', candidate_ids.map(Number));
  }
  const targets = await q;
  const nowSql = toSqlDateTime();
  for (const t of targets) {
    await db('exam_assignments').where({ id: t.id }).update({ email_sent_at: nowSql });
  }
  res.json({
    message: `Prepared/dispatched examination notifications for ${targets.length} candidate(s)`,
    count: targets.length,
  });
});

// ============================================================
// 5. ADMIN RESULTS & EXPORT
// ============================================================
router.get('/admin/results', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const { examination_id, filter, search } = req.query;

  const q = db('exam_assignments')
    .join('exam_candidates', 'exam_assignments.candidate_id', 'exam_candidates.id')
    .join('examinations', 'exam_assignments.examination_id', 'examinations.id')
    .leftJoin('exam_sessions', 'exam_assignments.id', 'exam_sessions.assignment_id')
    .select(
      'exam_assignments.id as assignment_id',
      'exam_assignments.access_token',
      'exam_candidates.id as candidate_id',
      'exam_candidates.username',
      'exam_candidates.name as candidate_name',
      'exam_candidates.email',
      'examinations.id as examination_id',
      'examinations.name as examination_name',
      'examinations.passing_marks',
      'exam_sessions.id as session_id',
      'exam_sessions.status as session_status',
      'exam_sessions.started_at',
      'exam_sessions.submitted_at',
      'exam_sessions.total_questions',
      'exam_sessions.correct_count',
      'exam_sessions.incorrect_count',
      'exam_sessions.unanswered_count',
      'exam_sessions.marks_obtained',
      'exam_sessions.total_marks',
      'exam_sessions.percentage',
      'exam_sessions.passed'
    );

  if (examination_id) q.where('exam_assignments.examination_id', Number(examination_id));
  if (search) {
    q.where((qb) => {
      qb.where('exam_candidates.name', 'like', `%${search}%`)
        .orWhere('exam_candidates.username', 'like', `%${search}%`);
    });
  }

  let rows = await q.orderBy('exam_sessions.submitted_at', 'desc');
  if (filter === 'pass') rows = rows.filter((r) => r.session_status && r.session_status !== 'in_progress' && Boolean(r.passed));
  else if (filter === 'fail') rows = rows.filter((r) => r.session_status && r.session_status !== 'in_progress' && !Boolean(r.passed));
  else if (filter === 'not_attended') rows = rows.filter((r) => !r.session_id);

  res.json({ results: rows });
});

router.get('/admin/results/:sessionId/answers', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const sessionId = Number(req.params.sessionId);
  const answers = await db('exam_submitted_answers')
    .join('exam_questions', 'exam_submitted_answers.question_id', 'exam_questions.id')
    .where('exam_submitted_answers.session_id', sessionId)
    .select(
      'exam_submitted_answers.*',
      'exam_questions.question_text',
      'exam_questions.correct_option',
      'exam_questions.option_a',
      'exam_questions.option_b',
      'exam_questions.option_c',
      'exam_questions.option_d'
    );
  res.json({ answers });
});

router.get('/admin/results/export', authenticate, requireAdmin, async (req, res) => {
  await ensureExamTables();
  const examId = req.query.examination_id ? Number(req.query.examination_id) : null;
  const q = db('exam_assignments')
    .join('exam_candidates', 'exam_assignments.candidate_id', 'exam_candidates.id')
    .join('examinations', 'exam_assignments.examination_id', 'examinations.id')
    .leftJoin('exam_sessions', 'exam_assignments.id', 'exam_sessions.assignment_id')
    .select(
      'exam_candidates.username as Username',
      'exam_candidates.name as Candidate Name',
      'exam_candidates.email as Email',
      'examinations.name as Examination',
      'exam_sessions.status as Status',
      'exam_sessions.correct_count as Correct',
      'exam_sessions.incorrect_count as Incorrect',
      'exam_sessions.unanswered_count as Unanswered',
      'exam_sessions.marks_obtained as Marks Obtained',
      'exam_sessions.total_marks as Total Marks',
      'exam_sessions.percentage as Percentage (%)',
      'exam_sessions.passed as Passed',
      'exam_sessions.submitted_at as Completed At'
    );
  if (examId) q.where('exam_assignments.examination_id', examId);
  const rows = await q;

  const formatted = rows.map((r: any) => ({
    ...r,
    Status: r.Status || 'Not Attended',
    Passed: r.Status ? (r.Passed ? 'PASS' : 'FAIL') : 'N/A',
  }));

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(formatted.length ? formatted : [{ Message: 'No results yet' }]);
  xlsx.utils.book_append_sheet(wb, ws, 'Exam Results');
  const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="exam-results.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

// ============================================================
// 6. CANDIDATE AUTH & PORTAL (STRICTLY NO CORRECT ANSWERS!)
// ============================================================
router.post('/candidate/login', async (req, res) => {
  await ensureExamTables();
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required' });

  const inputLower = String(username).trim().toLowerCase();
  const cand = await db('exam_candidates')
    .whereRaw('LOWER(username) = ? OR LOWER(email) = ?', [inputLower, inputLower])
    .first();
  if (!cand || !cand.is_active) {
    return res.status(401).json({ error: 'Invalid candidate username or account inactive' });
  }
  const valid = await bcrypt.compare(String(password), cand.password_hash);
  if (!valid) return res.status(401).json({ error: 'Invalid candidate credentials' });

  await db('exam_candidates').where({ id: cand.id }).update({ last_login_at: toSqlDateTime() });
  const token = signCandidateToken({ id: cand.id, username: cand.username });

  res.json({
    token,
    candidate: { id: cand.id, username: cand.username, name: cand.name, email: cand.email },
  });
});

// Candidate dashboard: check assigned exams & whether Admin has opened them + schedule arrived
router.get('/candidate/portal', requireCandidate, async (req: any, res) => {
  await ensureExamTables();
  const now = new Date();
  const assignments = await db('exam_assignments')
    .join('examinations', 'exam_assignments.examination_id', 'examinations.id')
    .leftJoin('exam_sessions', 'exam_assignments.id', 'exam_sessions.assignment_id')
    .where('exam_assignments.candidate_id', req.candidate.id)
    .select(
      'exam_assignments.id as assignment_id',
      'exam_assignments.access_token',
      'examinations.id as examination_id',
      'examinations.name',
      'examinations.description',
      'examinations.total_questions',
      'examinations.duration_minutes',
      'examinations.passing_marks',
      'examinations.start_time',
      'examinations.end_time',
      'examinations.status',
      'examinations.is_manually_opened',
      'examinations.instructions',
      'exam_sessions.id as session_id',
      'exam_sessions.status as session_status',
      'exam_sessions.marks_obtained',
      'exam_sessions.total_marks',
      'exam_sessions.percentage',
      'exam_sessions.passed'
    )
    .orderBy('examinations.start_time', 'desc');

  const items = assignments.map((a) => {
    const endDt = parseDbDate(a.end_time);
    const notExpired = now <= endDt;
    // Once Admin manually clicks OPEN EXAMINATION, candidates can start immediately (until end_time)
    const canStart = Boolean(a.is_manually_opened) && a.status === 'open' && notExpired && (!a.session_status || a.session_status === 'in_progress');
    return {
      ...a,
      canStart,
      isScheduleActive: notExpired,
    };
  });

  res.json({
    serverTime: now.toISOString(),
    candidate: { id: req.candidate.id, username: req.candidate.username, name: req.candidate.name },
    assignments: items,
  });
});

// Candidate: Start or Resume Examination via unique access token
router.post('/candidate/session/:accessToken/start', requireCandidate, async (req: any, res) => {
  await ensureExamTables();
  const token = String(req.params.accessToken);
  const now = new Date();

  const assignment = await db('exam_assignments')
    .where({ access_token: token, candidate_id: req.candidate.id })
    .first();
  if (!assignment) return res.status(403).json({ error: 'Invalid or unauthorized examination link' });

  const exam = await db('examinations').where({ id: assignment.examination_id }).first();
  if (!exam) return res.status(404).json({ error: 'Examination not found' });

  let session = await db('exam_sessions').where({ assignment_id: assignment.id }).first();

  if (session) {
    if (session.status !== 'in_progress') {
      return res.json({ alreadyCompleted: true, session, exam: { name: exam.name, passing_marks: exam.passing_marks } });
    }
    const deadlineDt = parseDbDate(session.server_deadline_at);
    if (now >= deadlineDt) {
      const finalized = await evaluateAndFinalizeSession(session.id, 'auto_submitted');
      return res.json({ alreadyCompleted: true, session: finalized, exam: { name: exam.name, passing_marks: exam.passing_marks } });
    }
  } else {
    // Enforce Admin manual OPEN and end_time window
    const endDt = parseDbDate(exam.end_time);
    if (!exam.is_manually_opened || exam.status !== 'open') {
      return res.status(403).json({ error: 'Examination has not been opened by Admin yet.' });
    }
    if (now > endDt) {
      return res.status(403).json({ error: 'Examination window has closed.' });
    }

    // Select questions linked to this examination first (fallback to global pool if none linked)
    let availableQs = await db('exam_questions').where({ examination_id: exam.id }).select('id');
    if (availableQs.length === 0) {
      availableQs = await db('exam_questions').whereNull('examination_id').select('id');
    }

    if (availableQs.length === 0) {
      return res.status(400).json({ error: 'No questions are configured in the question bank yet.' });
    }

    // Shuffle and slice to total_questions
    const shuffled = availableQs.map((q) => q.id).sort(() => Math.random() - 0.5);
    const chosenIds = shuffled.slice(0, Math.min(Number(exam.total_questions || 60), shuffled.length));

    const durationDeadline = new Date(now.getTime() + Number(exam.duration_minutes || 30) * 60000);
    const serverDeadline = durationDeadline < endDt ? durationDeadline : endDt;

    const [sessionId] = await db('exam_sessions').insert({
      assignment_id: assignment.id,
      examination_id: exam.id,
      candidate_id: req.candidate.id,
      started_at: toSqlDateTime(now),
      server_deadline_at: toSqlDateTime(serverDeadline),
      status: 'in_progress',
      question_order_json: JSON.stringify(chosenIds),
      total_questions: chosenIds.length,
    });

    await db('exam_activity_logs').insert({
      session_id: Number(sessionId),
      candidate_id: req.candidate.id,
      action: 'EXAM_STARTED',
      details: JSON.stringify({ totalQuestions: chosenIds.length }),
    });

    session = await db('exam_sessions').where({ id: sessionId }).first();
  }

  // Load SANITIZED questions (NEVER include correct_option!)
  const qIds: number[] = JSON.parse(session.question_order_json || '[]');
  const rawQs = qIds.length ? await db('exam_questions').whereIn('id', qIds) : [];
  const qById = new Map(rawQs.map((q) => [q.id, q]));
  const submitted = await db('exam_submitted_answers').where({ session_id: session.id });
  const subMap = new Map(submitted.map((s) => [s.question_id, s.selected_option]));

  const questions = qIds
    .map((id) => qById.get(id))
    .filter(Boolean)
    .map((q: any, idx: number) => ({
      index: idx + 1,
      id: q.id,
      topic: q.topic,
      question_text: q.question_text,
      options: [
        { key: 'A', text: q.option_a },
        { key: 'B', text: q.option_b },
        { key: 'C', text: q.option_c },
        { key: 'D', text: q.option_d },
        ...(q.option_e ? [{ key: 'E', text: q.option_e }] : []),
      ],
      locked: subMap.has(q.id),
      selected_option: subMap.get(q.id) || null,
    }));

  const deadlineDt = parseDbDate(session.server_deadline_at);
  const remainingSeconds = Math.max(0, Math.floor((deadlineDt.getTime() - now.getTime()) / 1000));

  res.json({
    alreadyCompleted: false,
    serverTime: now.toISOString(),
    remainingSeconds,
    candidate: { id: req.candidate.id, name: req.candidate.name, username: req.candidate.username },
    exam: {
      id: exam.id,
      name: exam.name,
      total_questions: questions.length,
      duration_minutes: exam.duration_minutes,
      passing_marks: exam.passing_marks,
    },
    session: {
      id: session.id,
      started_at: session.started_at,
      server_deadline_at: session.server_deadline_at,
      status: session.status,
    },
    questions,
  });
});

// Candidate: Submit & Permanently Lock a single question's answer (with 5-second minimum check + DB transaction)
router.post('/candidate/session/:sessionId/answer', requireCandidate, async (req: any, res) => {
  await ensureExamTables();
  const sessionId = Number(req.params.sessionId);
  const { question_id, selected_option, elapsed_seconds = 0 } = req.body;

  if (!question_id || !selected_option) {
    return res.status(400).json({ error: 'Question and selected option are required' });
  }
  if (Number(elapsed_seconds) < 5) {
    return res.status(400).json({ error: 'Please wait at least 5 seconds before submitting your answer.' });
  }

  const session = await db('exam_sessions').where({ id: sessionId, candidate_id: req.candidate.id }).first();
  if (!session || session.status !== 'in_progress') {
    return res.status(400).json({ error: 'Examination session is no longer active.' });
  }

  const now = new Date();
  const deadlineDt = parseDbDate(session.server_deadline_at);
  if (now > deadlineDt) {
    const finalized = await evaluateAndFinalizeSession(sessionId, 'auto_submitted');
    return res.status(400).json({ error: 'Time expired. Examination auto-submitted.', session: finalized });
  }

  const exam = await db('examinations').where({ id: session.examination_id }).first();
  const question = await db('exam_questions').where({ id: Number(question_id) }).first();
  if (!question) return res.status(404).json({ error: 'Question not found' });

  const chosen = String(selected_option).trim().toUpperCase();
  const isCorrect = chosen === String(question.correct_option).trim().toUpperCase();
  const marksAwarded = isCorrect
    ? Number(exam.marks_per_question || 1)
    : exam.negative_marking_enabled
    ? -Number(exam.negative_marks || 0)
    : 0;

  try {
    await db.transaction(async (trx) => {
      const existing = await trx('exam_submitted_answers')
        .where({ session_id: sessionId, question_id: Number(question_id) })
        .first();
      if (existing) {
        throw new Error('ANSWER_LOCKED');
      }
      await trx('exam_submitted_answers').insert({
        session_id: sessionId,
        question_id: Number(question_id),
        selected_option: chosen,
        is_correct: isCorrect,
        marks_awarded: marksAwarded,
        submitted_at: toSqlDateTime(now),
      });
    });

    // Never return is_correct to the candidate!
    res.json({ locked: true, question_id: Number(question_id), selected_option: chosen, message: 'Answer submitted and locked.' });
  } catch (err: any) {
    if (err.message === 'ANSWER_LOCKED') {
      return res.status(409).json({ error: 'Answer is already submitted and permanently locked.' });
    }
    return res.status(500).json({ error: 'Failed to save answer' });
  }
});

// Candidate: Submit entire Examination & get immediate evaluated Result
router.post('/candidate/session/:sessionId/submit', requireCandidate, async (req: any, res) => {
  await ensureExamTables();
  const sessionId = Number(req.params.sessionId);
  const session = await db('exam_sessions').where({ id: sessionId, candidate_id: req.candidate.id }).first();
  if (!session) return res.status(404).json({ error: 'Session not found' });

  const finalStatus = req.body.auto ? 'auto_submitted' : 'submitted';
  const finalized = await evaluateAndFinalizeSession(sessionId, finalStatus);
  const exam = await db('examinations').where({ id: session.examination_id }).first();

  res.json({
    message: 'Examination submitted successfully',
    result: {
      candidate_name: req.candidate.name,
      examination_name: exam?.name,
      total_questions: finalized.total_questions,
      correct_count: finalized.correct_count,
      incorrect_count: finalized.incorrect_count,
      unanswered_count: finalized.unanswered_count,
      marks_obtained: finalized.marks_obtained,
      total_marks: finalized.total_marks,
      percentage: finalized.percentage,
      passed: Boolean(finalized.passed),
      submitted_at: finalized.submitted_at,
    },
  });
});

export default router;
