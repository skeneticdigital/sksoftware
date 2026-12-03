import { Router } from 'express';
import db from '../config/db.js';
import { authenticate, requireAdmin, requireEmployee } from '../middleware/auth.js';
import { createNotification, logAudit } from '../services/audit.js';

const router = Router();

const OBJECTIVE_TYPES = new Set(['mcq', 'multiple_select', 'true_false', 'fill_blank']);

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function gradeAndFinalizeAttempt(
  attemptId: number,
  finalStatus: 'submitted' | 'auto_submitted' | 'terminated',
  terminationReason?: string
) {
  const attempt = await db('test_attempts').where({ id: attemptId }).first();
  if (!attempt || attempt.status !== 'in_progress') return attempt;

  const test = await db('tests').where({ id: attempt.test_id }).first();
  const testQuestions = await db('test_questions')
    .join('questions', 'test_questions.question_id', 'questions.id')
    .where('test_questions.test_id', attempt.test_id)
    .select('questions.*');

  const allOptions = await db('question_options')
    .whereIn(
      'question_id',
      testQuestions.map((q) => q.id)
    );
  const answers = await db('test_answers').where({ attempt_id: attemptId });
  const answerMap = new Map(answers.map((a) => [a.question_id, a]));

  let objectiveMarks = 0;

  for (const q of testQuestions) {
    const ans = answerMap.get(q.id);
    if (!ans) continue;

    if (OBJECTIVE_TYPES.has(q.question_type)) {
      let isCorrect = false;
      const qOpts = allOptions.filter((o) => o.question_id === q.id);
      const correctOptIds = qOpts.filter((o) => Boolean(o.is_correct)).map((o) => Number(o.id)).sort();

      if (q.question_type === 'mcq' || q.question_type === 'true_false') {
        let selected: number[] = [];
        try {
          selected = JSON.parse(ans.selected_option_ids_json || '[]').map(Number);
        } catch {
          selected = [];
        }
        if (correctOptIds.length > 0) {
          isCorrect = selected.length === 1 && correctOptIds.includes(selected[0]);
        } else if (q.correct_answer && ans.answer_text) {
          isCorrect = ans.answer_text.trim().toLowerCase() === String(q.correct_answer).trim().toLowerCase();
        }
      } else if (q.question_type === 'multiple_select') {
        let selected: number[] = [];
        try {
          selected = JSON.parse(ans.selected_option_ids_json || '[]').map(Number).sort();
        } catch {
          selected = [];
        }
        isCorrect =
          selected.length === correctOptIds.length &&
          selected.every((v, idx) => v === correctOptIds[idx]);
      } else if (q.question_type === 'fill_blank') {
        isCorrect =
          Boolean(ans.answer_text) &&
          Boolean(q.correct_answer) &&
          ans.answer_text.trim().toLowerCase() === String(q.correct_answer).trim().toLowerCase();
      }

      const hasAnswer =
        Boolean(ans.answer_text && ans.answer_text.trim()) ||
        (ans.selected_option_ids_json && ans.selected_option_ids_json !== '[]');

      let marksAwarded = 0;
      if (isCorrect) {
        marksAwarded = Number(q.marks || 0);
      } else if (hasAnswer && Number(q.negative_marks || 0) > 0) {
        marksAwarded = -Number(q.negative_marks || 0);
      }
      objectiveMarks += marksAwarded;

      await db('test_answers').where({ id: ans.id }).update({
        is_correct: isCorrect,
        marks_awarded: marksAwarded,
        needs_manual_grading: false,
      });
    } else {
      await db('test_answers').where({ id: ans.id }).update({
        needs_manual_grading: true,
      });
    }
  }

  const totalObtained = Math.max(0, Math.round(objectiveMarks * 100) / 100);
  const passed = totalObtained >= Number(test.passing_marks || 0);

  await db('test_attempts').where({ id: attemptId }).update({
    status: finalStatus,
    submitted_at: new Date().toISOString(),
    objective_marks: totalObtained,
    total_marks_obtained: totalObtained,
    passed,
    termination_reason: terminationReason || null,
  });

  const emp = await db('employees').where({ id: attempt.employee_id }).first();
  await createNotification({
    recipientType: 'admin',
    category: finalStatus === 'terminated' ? 'exam_violation' : 'test_completion',
    title: finalStatus === 'terminated' ? 'Exam Terminated (Violation)' : 'Test Completed',
    message: `${emp?.name} (${emp?.employee_code}) ${finalStatus} "${test.name}" — Score: ${totalObtained}/${test.total_marks}.`,
    link: '/admin/tests',
  });

  if (test.show_result_immediately) {
    await createNotification({
      recipientType: 'employee',
      recipientId: attempt.employee_id,
      category: 'test_result',
      title: 'Test Result Available',
      message: `Your result for "${test.name}" is available: ${totalObtained}/${test.total_marks} (${passed ? 'PASS' : 'FAIL'}).`,
      link: '/employee/tests',
    });
  }

  return db('test_attempts').where({ id: attemptId }).first();
}

// ================= ADMIN ROUTES =================

router.get('/admin', authenticate, requireAdmin, async (_req, res) => {
  const tests = await db('tests').orderBy('created_at', 'desc');
  const qCounts = await db('test_questions').select('test_id').count('id as count').groupBy('test_id');
  const aCounts = await db('test_assignments').select('test_id').count('id as count').groupBy('test_id');
  const attCounts = await db('test_attempts').select('test_id').count('id as count').groupBy('test_id');

  const qMap = new Map(qCounts.map((r: any) => [r.test_id, Number(r.count)]));
  const aMap = new Map(aCounts.map((r: any) => [r.test_id, Number(r.count)]));
  const attMap = new Map(attCounts.map((r: any) => [r.test_id, Number(r.count)]));

  res.json({
    tests: tests.map((t) => ({
      ...t,
      question_count: qMap.get(t.id) || 0,
      assigned_count: aMap.get(t.id) || 0,
      attempt_count: attMap.get(t.id) || 0,
    })),
  });
});

router.post('/admin', authenticate, requireAdmin, async (req, res) => {
  const {
    name,
    description,
    instructions,
    passing_marks = 0,
    start_time,
    end_time,
    duration_minutes = 30,
    max_attempts = 1,
    random_question_order = false,
    random_answer_order = false,
    fixed_start_mode = false,
    allowed_violations = 0,
    violation_action = 'terminate',
    show_result_immediately = true,
    allow_answer_review = false,
    assignment_scope = 'selected',
    question_ids = [],
    employee_ids = [],
    department_ids = [],
  } = req.body;

  if (!name || !start_time || !end_time || !Array.isArray(question_ids) || question_ids.length === 0) {
    return res.status(400).json({ error: 'Test name, start/end times, and at least one question are required' });
  }

  const selectedQuestions = await db('questions').whereIn('id', question_ids.map(Number));
  const totalMarks = selectedQuestions.reduce((acc, q) => acc + Number(q.marks || 0), 0);

  const [testId] = await db('tests').insert({
    name: String(name).trim(),
    description: description || null,
    instructions: instructions || 'Enter full-screen mode before starting. Do not switch tabs or exit full-screen.',
    total_marks: totalMarks,
    passing_marks: Number(passing_marks),
    start_time,
    end_time,
    duration_minutes: Number(duration_minutes),
    max_attempts: Number(max_attempts),
    random_question_order: Boolean(random_question_order),
    random_answer_order: Boolean(random_answer_order),
    fixed_start_mode: Boolean(fixed_start_mode),
    allowed_violations: Number(allowed_violations),
    violation_action,
    show_result_immediately: Boolean(show_result_immediately),
    allow_answer_review: Boolean(allow_answer_review),
    assignment_scope,
    status: 'published',
    created_by: req.user!.id,
  });

  await db('test_questions').insert(
    question_ids.map((qId: number, idx: number) => ({
      test_id: Number(testId),
      question_id: Number(qId),
      sort_order: idx + 1,
    }))
  );

  // Resolve target employees
  let targetEmpIds: number[] = [];
  if (assignment_scope === 'all') {
    const allEmps = await db('employees').where({ status: 'active' }).select('id');
    targetEmpIds = allEmps.map((e) => e.id);
  } else if (assignment_scope === 'department' && Array.isArray(department_ids) && department_ids.length > 0) {
    const deptEmps = await db('employees')
      .where({ status: 'active' })
      .whereIn('department_id', department_ids.map(Number))
      .select('id');
    targetEmpIds = deptEmps.map((e) => e.id);
  } else if (Array.isArray(employee_ids)) {
    targetEmpIds = employee_ids.map(Number);
  }

  const uniqueEmpIds = [...new Set(targetEmpIds)];
  if (uniqueEmpIds.length > 0) {
    await db('test_assignments').insert(
      uniqueEmpIds.map((empId) => ({
        test_id: Number(testId),
        employee_id: empId,
      }))
    );
    for (const empId of uniqueEmpIds) {
      await createNotification({
        recipientType: 'employee',
        recipientId: empId,
        category: 'test_assignment',
        title: 'New Examination Assigned',
        message: `You have been assigned the test "${name}" starting at ${new Date(start_time).toLocaleString()}.`,
        link: '/employee/tests',
      });
    }
  }

  await logAudit({
    actorType: 'admin',
    actorId: req.user!.id,
    action: 'CREATE_TEST',
    entityType: 'test',
    entityId: Number(testId),
    details: { name, questionCount: question_ids.length, assignedEmployees: uniqueEmpIds.length },
    ipAddress: req.ip,
  });

  const test = await db('tests').where({ id: testId }).first();
  res.status(201).json({ test });
});

router.delete('/admin/:id', authenticate, requireAdmin, async (req, res) => {
  await db('tests').where({ id: Number(req.params.id) }).del();
  res.json({ message: 'Test deleted' });
});

// Admin: View all attempts & violations for a test
router.get('/admin/:id/attempts', authenticate, requireAdmin, async (req, res) => {
  const testId = Number(req.params.id);
  const attempts = await db('test_attempts')
    .join('employees', 'test_attempts.employee_id', 'employees.id')
    .where('test_attempts.test_id', testId)
    .select('test_attempts.*', 'employees.employee_code', 'employees.name as employee_name', 'employees.email')
    .orderBy('test_attempts.started_at', 'desc');

  const violations = await db('exam_violations').where({ test_id: testId }).orderBy('occurred_at', 'desc');
  res.json({ attempts, violations });
});

// Admin: Grant extra attempt to an employee (e.g., after termination)
router.post('/admin/:testId/grant-attempt/:employeeId', authenticate, requireAdmin, async (req, res) => {
  const testId = Number(req.params.testId);
  const employeeId = Number(req.params.employeeId);
  await db('test_assignments')
    .where({ test_id: testId, employee_id: employeeId })
    .increment('extra_attempts_granted', 1);
  res.json({ message: 'Extra attempt granted to employee' });
});

// Admin: Get attempt answers for manual grading
router.get('/admin/attempts/:attemptId/answers', authenticate, requireAdmin, async (req, res) => {
  const attemptId = Number(req.params.attemptId);
  const attempt = await db('test_attempts')
    .join('tests', 'test_attempts.test_id', 'tests.id')
    .join('employees', 'test_attempts.employee_id', 'employees.id')
    .where('test_attempts.id', attemptId)
    .select('test_attempts.*', 'tests.name as test_name', 'tests.total_marks', 'tests.passing_marks', 'employees.name as employee_name', 'employees.employee_code')
    .first();

  if (!attempt) return res.status(404).json({ error: 'Attempt not found' });

  const answers = await db('test_answers')
    .join('questions', 'test_answers.question_id', 'questions.id')
    .where('test_answers.attempt_id', attemptId)
    .select('test_answers.*', 'questions.title', 'questions.description', 'questions.question_type', 'questions.marks as max_marks', 'questions.correct_answer');

  const violations = await db('exam_violations').where({ attempt_id: attemptId }).orderBy('occurred_at', 'asc');
  res.json({ attempt, answers, violations });
});

// Admin: Grade descriptive answers
router.put('/admin/attempts/:attemptId/grade', authenticate, requireAdmin, async (req, res) => {
  const attemptId = Number(req.params.attemptId);
  const { grades } = req.body; // [{ answer_id, marks_awarded, grader_feedback }]
  if (!Array.isArray(grades)) return res.status(400).json({ error: 'grades array is required' });

  for (const g of grades) {
    await db('test_answers')
      .where({ id: Number(g.answer_id), attempt_id: attemptId })
      .update({
        marks_awarded: Number(g.marks_awarded || 0),
        grader_feedback: g.grader_feedback || null,
        needs_manual_grading: false,
        graded_by: req.user!.id,
      });
  }

  const allAnswers = await db('test_answers')
    .join('questions', 'test_answers.question_id', 'questions.id')
    .where('test_answers.attempt_id', attemptId)
    .select('test_answers.marks_awarded', 'questions.question_type');

  let obj = 0;
  let desc = 0;
  for (const a of allAnswers) {
    if (OBJECTIVE_TYPES.has(a.question_type)) obj += Number(a.marks_awarded || 0);
    else desc += Number(a.marks_awarded || 0);
  }
  const total = Math.max(0, Math.round((obj + desc) * 100) / 100);
  const attempt = await db('test_attempts').where({ id: attemptId }).first();
  const test = await db('tests').where({ id: attempt.test_id }).first();
  const passed = total >= Number(test.passing_marks || 0);

  await db('test_attempts').where({ id: attemptId }).update({
    objective_marks: obj,
    descriptive_marks: desc,
    total_marks_obtained: total,
    passed,
  });

  res.json({ message: 'Grading saved', total_marks_obtained: total, passed });
});

// ================= EMPLOYEE ROUTES =================

// Employee: List assigned tests categorized by status
router.get('/my-tests', authenticate, requireEmployee, async (req, res) => {
  const now = new Date();
  const assignments = await db('test_assignments')
    .join('tests', 'test_assignments.test_id', 'tests.id')
    .where('test_assignments.employee_id', req.user!.id)
    .where('tests.status', 'published')
    .select('tests.*', 'test_assignments.extra_attempts_granted')
    .orderBy('tests.start_time', 'desc');

  const attempts = await db('test_attempts')
    .where({ employee_id: req.user!.id })
    .orderBy('attempt_number', 'desc');

  const enriched = assignments.map((t) => {
    const myAttempts = attempts.filter((a) => a.test_id === t.id);
    const activeAttempt = myAttempts.find((a) => a.status === 'in_progress') || null;
    const completedAttempts = myAttempts.filter((a) => a.status !== 'in_progress');
    const maxAllowed = Number(t.max_attempts || 1) + Number(t.extra_attempts_granted || 0);
    const startDt = new Date(t.start_time);
    const endDt = new Date(t.end_time);

    let phase: 'upcoming' | 'active' | 'ended' = 'active';
    if (now < startDt) phase = 'upcoming';
    else if (now > endDt) phase = 'ended';

    const canStart =
      phase === 'active' &&
      (Boolean(activeAttempt) || myAttempts.length < maxAllowed);

    return {
      ...t,
      phase,
      canStart,
      attemptsUsed: myAttempts.length,
      maxAllowedAttempts: maxAllowed,
      activeAttempt,
      completedAttempts: completedAttempts.map((a) => ({
        id: a.id,
        attempt_number: a.attempt_number,
        status: a.status,
        started_at: a.started_at,
        submitted_at: a.submitted_at,
        total_marks_obtained: t.show_result_immediately ? a.total_marks_obtained : null,
        passed: t.show_result_immediately ? a.passed : null,
        violation_count: a.violation_count,
        termination_reason: a.termination_reason,
      })),
    };
  });

  res.json({ serverTime: now.toISOString(), tests: enriched });
});

// Employee: Start or Resume Test (NEVER sends correct answers!)
router.post('/:testId/start', authenticate, requireEmployee, async (req, res) => {
  const testId = Number(req.params.testId);
  const employeeId = req.user!.id;
  const now = new Date();

  const assignment = await db('test_assignments').where({ test_id: testId, employee_id: employeeId }).first();
  if (!assignment) return res.status(403).json({ error: 'This test is not assigned to you' });

  const test = await db('tests').where({ id: testId, status: 'published' }).first();
  if (!test) return res.status(404).json({ error: 'Test not found' });

  const startDt = new Date(test.start_time);
  const endDt = new Date(test.end_time);
  if (now < startDt) {
    return res.status(400).json({ error: `Test has not started yet. Starts at ${startDt.toLocaleString()}.` });
  }
  if (now > endDt) {
    return res.status(400).json({ error: 'Test window has ended.' });
  }

  let attempt = await db('test_attempts')
    .where({ test_id: testId, employee_id: employeeId, status: 'in_progress' })
    .first();

  if (attempt) {
    // Check if server deadline already passed
    if (now >= new Date(attempt.server_deadline_at)) {
      const finalized = await gradeAndFinalizeAttempt(attempt.id, 'auto_submitted', 'Time expired');
      return res.status(400).json({ error: 'Your test timer has expired and the test was auto-submitted.', attempt: finalized });
    }
  } else {
    const prevCountRow = await db('test_attempts')
      .where({ test_id: testId, employee_id: employeeId })
      .count('id as count')
      .first();
    const prevCount = Number(prevCountRow?.count || 0);
    const maxAllowed = Number(test.max_attempts || 1) + Number(assignment.extra_attempts_granted || 0);

    if (prevCount >= maxAllowed) {
      return res.status(403).json({ error: 'Maximum test attempts reached. Contact Admin to allow another attempt.' });
    }

    // Server-controlled deadline
    const baseStart = test.fixed_start_mode ? startDt : now;
    const durationDeadline = new Date(baseStart.getTime() + Number(test.duration_minutes) * 60000);
    const serverDeadline = durationDeadline < endDt ? durationDeadline : endDt;

    const tq = await db('test_questions').where({ test_id: testId }).orderBy('sort_order', 'asc');
    let qIds = tq.map((x) => x.question_id);
    if (test.random_question_order) qIds = shuffleArray(qIds);

    const [attemptId] = await db('test_attempts').insert({
      test_id: testId,
      employee_id: employeeId,
      attempt_number: prevCount + 1,
      started_at: now.toISOString(),
      server_deadline_at: serverDeadline.toISOString(),
      status: 'in_progress',
      question_order_json: JSON.stringify(qIds),
    });
    attempt = await db('test_attempts').where({ id: attemptId }).first();
  }

  // Load sanitized questions (NO correct_answer, NO is_correct, NO explanation)
  const qIds: number[] = JSON.parse(attempt.question_order_json || '[]');
  const rawQuestions = qIds.length ? await db('questions').whereIn('id', qIds) : [];
  const rawOptions = qIds.length
    ? await db('question_options').whereIn('question_id', qIds).orderBy('sort_order', 'asc')
    : [];
  const savedAnswers = await db('test_answers').where({ attempt_id: attempt.id });

  const qById = new Map(rawQuestions.map((q) => [q.id, q]));
  const questions = qIds
    .map((id) => qById.get(id))
    .filter(Boolean)
    .map((q: any) => {
      let opts = rawOptions
        .filter((o) => o.question_id === q.id)
        .map((o) => ({ id: o.id, option_label: o.option_label, option_text: o.option_text }));
      if (test.random_answer_order) opts = shuffleArray(opts);
      const ans = savedAnswers.find((a) => a.question_id === q.id);
      return {
        id: q.id,
        title: q.title,
        description: q.description,
        image_url: q.image_url,
        question_type: q.question_type,
        marks: q.marks,
        negative_marks: q.negative_marks,
        options: opts,
        savedAnswer: ans
          ? {
              answer_text: ans.answer_text,
              selected_option_ids: JSON.parse(ans.selected_option_ids_json || '[]'),
            }
          : null,
      };
    });

  const remainingSeconds = Math.max(
    0,
    Math.floor((new Date(attempt.server_deadline_at).getTime() - now.getTime()) / 1000)
  );

  res.json({
    serverTime: now.toISOString(),
    remainingSeconds,
    test: {
      id: test.id,
      name: test.name,
      description: test.description,
      instructions: test.instructions,
      total_marks: test.total_marks,
      passing_marks: test.passing_marks,
      duration_minutes: test.duration_minutes,
      allowed_violations: test.allowed_violations,
      violation_action: test.violation_action,
    },
    attempt: {
      id: attempt.id,
      started_at: attempt.started_at,
      server_deadline_at: attempt.server_deadline_at,
      violation_count: attempt.violation_count,
      status: attempt.status,
    },
    questions,
  });
});

// Employee: Save answer (auto-save)
router.post('/attempts/:attemptId/answer', authenticate, requireEmployee, async (req, res) => {
  const attemptId = Number(req.params.attemptId);
  const { question_id, answer_text, selected_option_ids } = req.body;

  const attempt = await db('test_attempts')
    .where({ id: attemptId, employee_id: req.user!.id })
    .first();
  if (!attempt || attempt.status !== 'in_progress') {
    return res.status(400).json({ error: 'Test attempt is no longer active' });
  }

  if (new Date() > new Date(attempt.server_deadline_at)) {
    await gradeAndFinalizeAttempt(attemptId, 'auto_submitted', 'Deadline passed');
    return res.status(400).json({ error: 'Deadline passed. Test has been auto-submitted.' });
  }

  const existing = await db('test_answers')
    .where({ attempt_id: attemptId, question_id: Number(question_id) })
    .first();

  const payload = {
    answer_text: answer_text ?? null,
    selected_option_ids_json: JSON.stringify(Array.isArray(selected_option_ids) ? selected_option_ids : []),
    updated_at: new Date().toISOString(),
  };

  if (existing) {
    await db('test_answers').where({ id: existing.id }).update(payload);
  } else {
    await db('test_answers').insert({
      attempt_id: attemptId,
      question_id: Number(question_id),
      ...payload,
    });
  }

  res.json({ saved: true });
});

// Employee: Report exam security violation (full-screen exit, tab switch, reload, etc.)
router.post('/attempts/:attemptId/violation', authenticate, requireEmployee, async (req, res) => {
  const attemptId = Number(req.params.attemptId);
  const { violation_type, details } = req.body;

  const attempt = await db('test_attempts')
    .where({ id: attemptId, employee_id: req.user!.id })
    .first();
  if (!attempt || attempt.status !== 'in_progress') {
    return res.json({ terminated: true, status: attempt?.status || 'terminated' });
  }

  const test = await db('tests').where({ id: attempt.test_id }).first();
  await db('exam_violations').insert({
    attempt_id: attemptId,
    employee_id: req.user!.id,
    test_id: attempt.test_id,
    violation_type: violation_type || 'tab_switch',
    details: details || null,
  });

  const newCount = Number(attempt.violation_count || 0) + 1;
  await db('test_attempts').where({ id: attemptId }).update({ violation_count: newCount });

  if (newCount > Number(test.allowed_violations || 0)) {
    const action = test.violation_action === 'auto_submit' ? 'auto_submitted' : 'terminated';
    const reason =
      violation_type === 'tab_switch'
        ? 'Your examination has been terminated due to a tab-switch violation.'
        : `Your examination has been ${action === 'terminated' ? 'terminated' : 'auto-submitted'} due to exceeding the allowed security violation limit (${violation_type}).`;
    const finalized = await gradeAndFinalizeAttempt(attemptId, action, reason);
    return res.json({
      terminated: true,
      violation_count: newCount,
      message: reason,
      attempt: finalized,
    });
  }

  res.json({
    terminated: false,
    violation_count: newCount,
    remainingWarnings: Math.max(0, Number(test.allowed_violations) - newCount),
    message: `Warning ${newCount}/${test.allowed_violations}: ${violation_type} detected and recorded.`,
  });
});

// Employee: Submit test
router.post('/attempts/:attemptId/submit', authenticate, requireEmployee, async (req, res) => {
  const attemptId = Number(req.params.attemptId);
  const attempt = await db('test_attempts')
    .where({ id: attemptId, employee_id: req.user!.id })
    .first();
  if (!attempt) return res.status(404).json({ error: 'Attempt not found' });
  if (attempt.status !== 'in_progress') {
    return res.json({ message: 'Test already submitted', attempt });
  }

  const finalized = await gradeAndFinalizeAttempt(attemptId, 'submitted');
  res.json({ message: 'Test submitted successfully', attempt: finalized });
});

// Employee: View Test Result (respects Admin settings)
router.get('/attempts/:attemptId/result', authenticate, requireEmployee, async (req, res) => {
  const attemptId = Number(req.params.attemptId);
  const attempt = await db('test_attempts')
    .where({ id: attemptId, employee_id: req.user!.id })
    .first();
  if (!attempt) return res.status(404).json({ error: 'Attempt not found' });

  const test = await db('tests').where({ id: attempt.test_id }).first();
  if (!test.show_result_immediately) {
    return res.json({
      resultHidden: true,
      message: 'Results will be published by Admin after review.',
      attempt: { id: attempt.id, status: attempt.status, submitted_at: attempt.submitted_at },
    });
  }

  let review: any[] = [];
  if (test.allow_answer_review) {
    review = await db('test_answers')
      .join('questions', 'test_answers.question_id', 'questions.id')
      .where('test_answers.attempt_id', attemptId)
      .select(
        'questions.title',
        'questions.description',
        'questions.marks',
        'questions.explanation',
        'test_answers.answer_text',
        'test_answers.is_correct',
        'test_answers.marks_awarded',
        'test_answers.grader_feedback'
      );
  }

  res.json({
    resultHidden: false,
    test: {
      name: test.name,
      total_marks: test.total_marks,
      passing_marks: test.passing_marks,
      allow_answer_review: Boolean(test.allow_answer_review),
    },
    attempt,
    review,
  });
});

export default router;
