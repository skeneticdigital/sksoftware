import { Router } from 'express';
import xlsx from 'xlsx';
import fs from 'fs';
import db from '../config/db.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { uploadQuestionImage, uploadImportFile } from '../config/upload.js';
import { logAudit } from '../services/audit.js';

const router = Router();

// Question Banks
router.get('/banks', authenticate, requireAdmin, async (_req, res) => {
  const banks = await db('question_banks').orderBy('created_at', 'desc');
  res.json({ banks });
});

router.post('/banks', authenticate, requireAdmin, async (req, res) => {
  const { name, category, description } = req.body;
  if (!name || !category) return res.status(400).json({ error: 'Bank name and category are required' });
  const [id] = await db('question_banks').insert({
    name: String(name).trim(),
    category: String(category).trim(),
    description: description || null,
    created_by: req.user!.id,
  });
  const bank = await db('question_banks').where({ id }).first();
  res.status(201).json({ bank });
});

// List questions (Admin only - includes correct answers)
router.get('/', authenticate, requireAdmin, async (req, res) => {
  const { search, category, question_type, difficulty, question_bank_id } = req.query;
  const q = db('questions');
  if (search) {
    q.where((qb) => {
      qb.where('title', 'like', `%${search}%`).orWhere('description', 'like', `%${search}%`);
    });
  }
  if (category) q.where({ category: String(category) });
  if (question_type) q.where({ question_type: String(question_type) });
  if (difficulty) q.where({ difficulty: String(difficulty) });
  if (question_bank_id) q.where({ question_bank_id: Number(question_bank_id) });

  const questions = await q.orderBy('id', 'desc');
  const qIds = questions.map((x) => x.id);
  const options = qIds.length
    ? await db('question_options').whereIn('question_id', qIds).orderBy('sort_order', 'asc')
    : [];

  const enriched = questions.map((item) => ({
    ...item,
    options: options.filter((o) => o.question_id === item.id),
  }));

  res.json({ questions: enriched });
});

// Create question (with optional image upload)
router.post('/', authenticate, requireAdmin, uploadQuestionImage.single('image'), async (req, res) => {
  const {
    question_bank_id,
    title,
    description,
    question_type,
    correct_answer,
    marks = 1,
    negative_marks = 0,
    difficulty = 'medium',
    category = 'General',
    explanation,
    options,
  } = req.body;

  if (!title || !description || !question_type) {
    return res.status(400).json({ error: 'Title, description, and question type are required' });
  }

  const imageUrl = req.file ? `/uploads/questions/${req.file.filename}` : null;
  const [questionId] = await db('questions').insert({
    question_bank_id: question_bank_id ? Number(question_bank_id) : null,
    title: String(title).trim(),
    description: String(description).trim(),
    image_url: imageUrl,
    question_type,
    correct_answer: correct_answer ?? null,
    marks: Number(marks),
    negative_marks: Number(negative_marks),
    difficulty,
    category,
    explanation: explanation || null,
    created_by: req.user!.id,
  });

  let parsedOptions: any[] = [];
  if (typeof options === 'string') {
    try {
      parsedOptions = JSON.parse(options);
    } catch {
      parsedOptions = [];
    }
  } else if (Array.isArray(options)) {
    parsedOptions = options;
  }

  if (parsedOptions.length > 0) {
    const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
    await db('question_options').insert(
      parsedOptions.map((o, idx) => ({
        question_id: Number(questionId),
        option_label: o.option_label || labels[idx] || String(idx + 1),
        option_text: String(o.option_text || ''),
        is_correct: Boolean(o.is_correct),
        sort_order: idx + 1,
      }))
    );
  }

  const created = await db('questions').where({ id: questionId }).first();
  const createdOpts = await db('question_options').where({ question_id: questionId }).orderBy('sort_order', 'asc');
  res.status(201).json({ question: { ...created, options: createdOpts } });
});

// Update question
router.put('/:id', authenticate, requireAdmin, uploadQuestionImage.single('image'), async (req, res) => {
  const id = Number(req.params.id);
  const existing = await db('questions').where({ id }).first();
  if (!existing) return res.status(404).json({ error: 'Question not found' });

  const updates: Record<string, any> = { updated_at: new Date().toISOString() };
  const fields = ['title', 'description', 'question_type', 'correct_answer', 'difficulty', 'category', 'explanation'];
  for (const f of fields) {
    if (req.body[f] !== undefined) updates[f] = req.body[f];
  }
  if (req.body.marks !== undefined) updates.marks = Number(req.body.marks);
  if (req.body.negative_marks !== undefined) updates.negative_marks = Number(req.body.negative_marks);
  if (req.body.question_bank_id !== undefined) updates.question_bank_id = req.body.question_bank_id ? Number(req.body.question_bank_id) : null;
  if (req.file) updates.image_url = `/uploads/questions/${req.file.filename}`;

  await db('questions').where({ id }).update(updates);

  if (req.body.options !== undefined) {
    let parsedOptions: any[] = [];
    if (typeof req.body.options === 'string') {
      try {
        parsedOptions = JSON.parse(req.body.options);
      } catch {
        parsedOptions = [];
      }
    } else if (Array.isArray(req.body.options)) {
      parsedOptions = req.body.options;
    }
    await db('question_options').where({ question_id: id }).del();
    if (parsedOptions.length > 0) {
      const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
      await db('question_options').insert(
        parsedOptions.map((o, idx) => ({
          question_id: id,
          option_label: o.option_label || labels[idx] || String(idx + 1),
          option_text: String(o.option_text || ''),
          is_correct: Boolean(o.is_correct),
          sort_order: idx + 1,
        }))
      );
    }
  }

  const updated = await db('questions').where({ id }).first();
  const updatedOpts = await db('question_options').where({ question_id: id }).orderBy('sort_order', 'asc');
  res.json({ question: { ...updated, options: updatedOpts } });
});

// Delete question
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
  await db('questions').where({ id: Number(req.params.id) }).del();
  res.json({ message: 'Question deleted' });
});

// Bulk upload questions via Excel/CSV
router.post('/bulk-upload', authenticate, requireAdmin, uploadImportFile.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Please upload a CSV or Excel file' });

  try {
    const workbook = xlsx.readFile(req.file.path);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = xlsx.utils.sheet_to_json<Record<string, any>>(sheet);

    let created = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const title = String(r.title || r['Question Title'] || '').trim();
      const description = String(r.description || r['Question Description'] || title).trim();
      const qType = String(r.question_type || r['Question Type'] || 'mcq').trim().toLowerCase();
      const marks = Number(r.marks || r['Marks'] || 1);
      const negMarks = Number(r.negative_marks || r['Negative Marks'] || 0);
      const difficulty = String(r.difficulty || r['Difficulty'] || 'medium').toLowerCase();
      const category = String(r.category || r['Category'] || 'General').trim();
      const correctAns = String(r.correct_answer || r['Correct Answer'] || '').trim();
      const explanation = String(r.explanation || r['Explanation'] || '').trim();

      if (!title) {
        errors.push(`Row ${i + 2}: Missing title`);
        continue;
      }

      const [qId] = await db('questions').insert({
        title,
        description,
        question_type: qType,
        correct_answer: correctAns || null,
        marks,
        negative_marks: negMarks,
        difficulty,
        category,
        explanation: explanation || null,
        created_by: req.user!.id,
      });

      const optKeys = ['option_a', 'option_b', 'option_c', 'option_d'];
      const labels = ['A', 'B', 'C', 'D'];
      const correctLabels = correctAns.toUpperCase().split(',').map((s) => s.trim());

      const optsToInsert: any[] = [];
      optKeys.forEach((k, idx) => {
        const val = r[k] || r[`Option ${labels[idx]}`];
        if (val !== undefined && String(val).trim() !== '') {
          optsToInsert.push({
            question_id: Number(qId),
            option_label: labels[idx],
            option_text: String(val).trim(),
            is_correct: correctLabels.includes(labels[idx]) || String(val).trim().toLowerCase() === correctAns.toLowerCase(),
            sort_order: idx + 1,
          });
        }
      });

      if (optsToInsert.length > 0) {
        await db('question_options').insert(optsToInsert);
      }
      created++;
    }

    fs.unlink(req.file.path, () => {});
    await logAudit({
      actorType: 'admin',
      actorId: req.user!.id,
      action: 'BULK_UPLOAD_QUESTIONS',
      entityType: 'question',
      details: { totalRows: rows.length, created },
      ipAddress: req.ip,
    });

    res.json({ message: `Imported ${created} of ${rows.length} questions`, created, totalRows: rows.length, errors });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to parse questions file' });
  }
});

export default router;
