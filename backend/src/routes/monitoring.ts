import { Router } from 'express';
import db, { toSqlDateTime } from '../config/db.js';
import {
  authenticate,
  requireAdmin,
  requireEmployee,
  requireEmployeePermission,
} from '../middleware/auth.js';
import { createNotification, logAudit } from '../services/audit.js';

const router = Router();

// Auto-mark non-completed tasks past their deadline as 'overdue'
async function autoMarkOverdueTasks() {
  const nowSql = toSqlDateTime();
  await db('tasks')
    .whereNotIn('status', ['completed', 'overdue'])
    .where('deadline', '<', nowSql)
    .update({ status: 'overdue', updated_at: nowSql });
}

// Admin: List employees with individual monitoring toggles
router.get('/permissions', authenticate, requireAdmin, async (_req, res) => {
  const rows = await db('employees')
    .leftJoin('departments', 'employees.department_id', 'departments.id')
    .leftJoin('employee_permissions', 'employees.id', 'employee_permissions.employee_id')
    .select(
      'employees.id',
      'employees.employee_code',
      'employees.name',
      'employees.email',
      'employees.designation',
      'employees.status',
      'departments.name as department_name',
      'employee_permissions.work_monitoring_enabled',
      'employee_permissions.task_monitoring_enabled',
      'employee_permissions.can_view_exam_results'
    )
    .orderBy('employees.name', 'asc');
  res.json({ employees: rows });
});

// Admin: Toggle individual employee monitoring permissions
router.put('/permissions/:employeeId', authenticate, requireAdmin, async (req, res) => {
  const employeeId = Number(req.params.employeeId);
  const { work_monitoring_enabled, task_monitoring_enabled, can_view_exam_results } = req.body;

  const existing = await db('employee_permissions').where({ employee_id: employeeId }).first();
  const payload = {
    work_monitoring_enabled: Boolean(work_monitoring_enabled),
    task_monitoring_enabled: Boolean(task_monitoring_enabled),
    ...(can_view_exam_results !== undefined && { can_view_exam_results: Boolean(can_view_exam_results) }),
    updated_by: req.user!.id,
    updated_at: toSqlDateTime(),
  };

  if (existing) {
    await db('employee_permissions').where({ employee_id: employeeId }).update(payload);
  } else {
    await db('employee_permissions').insert({ employee_id: employeeId, ...payload });
  }

  await logAudit({
    actorType: 'admin',
    actorId: req.user!.id,
    action: 'UPDATE_EMPLOYEE_MONITORING_PERMISSIONS',
    entityType: 'employee',
    entityId: employeeId,
    details: payload,
    ipAddress: req.ip,
  });

  res.json({ message: 'Permissions updated', permissions: payload });
});

// Admin: List all tasks
router.get('/tasks', authenticate, requireAdmin, async (req, res) => {
  await autoMarkOverdueTasks();
  const { employee_id, status, priority } = req.query;

  const q = db('tasks')
    .leftJoin('task_assignments', 'tasks.id', 'task_assignments.task_id')
    .leftJoin('employees', 'task_assignments.employee_id', 'employees.id')
    .select(
      'tasks.*',
      'employees.id as assigned_employee_id',
      'employees.employee_code',
      'employees.name as assigned_employee_name'
    );

  if (employee_id) q.where('task_assignments.employee_id', Number(employee_id));
  if (status) q.where('tasks.status', String(status));
  if (priority) q.where('tasks.priority', String(priority));

  const tasks = await q.orderBy('tasks.deadline', 'asc');
  const comments = await db('task_comments').orderBy('created_at', 'asc');
  const commentsByTask = new Map<number, any[]>();
  for (const c of comments) {
    const arr = commentsByTask.get(c.task_id) || [];
    arr.push(c);
    commentsByTask.set(c.task_id, arr);
  }

  const enriched = tasks.map((t) => ({
    ...t,
    is_overdue: t.status !== 'completed' && new Date(t.deadline) < new Date(),
    comments: commentsByTask.get(t.id) || [],
  }));

  res.json({ tasks: enriched });
});

// Admin: Create and assign task
router.post('/tasks', authenticate, requireAdmin, async (req, res) => {
  const { title, description, start_date, deadline, priority = 'medium', employee_id } = req.body;
  if (!title || !start_date || !deadline || !employee_id) {
    return res.status(400).json({ error: 'Title, start date, deadline, and assigned employee are required' });
  }

  const [taskId] = await db('tasks').insert({
    title: String(title).trim(),
    description: description || null,
    start_date: String(start_date).slice(0, 10),
    deadline: toSqlDateTime(deadline),
    priority,
    status: 'not_started',
    progress_percent: 0,
    created_by: req.user!.id,
  });

  await db('task_assignments').insert({
    task_id: Number(taskId),
    employee_id: Number(employee_id),
    assigned_by: req.user!.id,
  });

  await createNotification({
    recipientType: 'employee',
    recipientId: Number(employee_id),
    category: 'task_assignment',
    title: 'New Task Assigned',
    message: `You have been assigned a new task: "${title}" (Due: ${deadline}).`,
    link: '/employee/tasks',
  });

  await logAudit({
    actorType: 'admin',
    actorId: req.user!.id,
    action: 'CREATE_TASK',
    entityType: 'task',
    entityId: Number(taskId),
    details: { employee_id, title },
    ipAddress: req.ip,
  });

  const task = await db('tasks').where({ id: taskId }).first();
  res.status(201).json({ task });
});

// Admin: Update task
router.put('/tasks/:id', authenticate, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const { title, description, start_date, deadline, priority, status, progress_percent } = req.body;
  const updates: Record<string, any> = { updated_at: toSqlDateTime() };
  if (title !== undefined) updates.title = title;
  if (description !== undefined) updates.description = description;
  if (start_date !== undefined) updates.start_date = String(start_date).slice(0, 10);
  if (deadline !== undefined) updates.deadline = toSqlDateTime(deadline);
  if (priority !== undefined) updates.priority = priority;
  if (status !== undefined) {
    updates.status = status;
    if (status === 'completed') updates.completed_at = toSqlDateTime();
  }
  if (progress_percent !== undefined) updates.progress_percent = Math.min(100, Math.max(0, Number(progress_percent)));

  await db('tasks').where({ id }).update(updates);
  const task = await db('tasks').where({ id }).first();
  res.json({ task });
});

// Admin: Delete task
router.delete('/tasks/:id', authenticate, requireAdmin, async (req, res) => {
  await db('tasks').where({ id: Number(req.params.id) }).del();
  res.json({ message: 'Task deleted' });
});

// Admin: Add comment / feedback on task
router.post('/tasks/:id/comments', authenticate, requireAdmin, async (req, res) => {
  const taskId = Number(req.params.id);
  const { comment } = req.body;
  if (!comment) return res.status(400).json({ error: 'Comment text is required' });
  const [id] = await db('task_comments').insert({
    task_id: taskId,
    author_type: 'admin',
    author_id: req.user!.id,
    comment: String(comment).trim(),
  });
  const created = await db('task_comments').where({ id }).first();
  res.status(201).json({ comment: created });
});

// Admin: Individual Employee Work Reports
router.get('/reports', authenticate, requireAdmin, async (_req, res) => {
  const employees = await db('employees')
    .leftJoin('departments', 'employees.department_id', 'departments.id')
    .select('employees.id', 'employees.employee_code', 'employees.name', 'departments.name as department_name');

  const assignments = await db('task_assignments')
    .join('tasks', 'task_assignments.task_id', 'tasks.id')
    .select('task_assignments.employee_id', 'tasks.*');

  const now = new Date();
  const report = employees.map((emp) => {
    const empTasks = assignments.filter((a) => a.employee_id === emp.id);
    const completed = empTasks.filter((t) => t.status === 'completed').length;
    const pending = empTasks.filter((t) => t.status !== 'completed').length;
    const overdue = empTasks.filter((t) => t.status !== 'completed' && new Date(t.deadline) < now).length;
    const avgProgress = empTasks.length
      ? Math.round(empTasks.reduce((acc, t) => acc + Number(t.progress_percent || 0), 0) / empTasks.length)
      : 0;
    return {
      ...emp,
      totalTasks: empTasks.length,
      completedTasks: completed,
      pendingTasks: pending,
      overdueTasks: overdue,
      averageProgress: avgProgress,
    };
  });

  res.json({ report });
});

// ================= EMPLOYEE PROTECTED ENDPOINTS =================

// Employee: View own assigned tasks (STRICT server-side permission check!)
router.get(
  '/my-tasks',
  authenticate,
  requireEmployee,
  requireEmployeePermission('any_monitoring'),
  async (req, res) => {
    await autoMarkOverdueTasks();
    const tasks = await db('tasks')
      .join('task_assignments', 'tasks.id', 'task_assignments.task_id')
      .where('task_assignments.employee_id', req.user!.id)
      .select('tasks.*')
      .orderBy('tasks.deadline', 'asc');

    const taskIds = tasks.map((t) => t.id);
    const comments = taskIds.length
      ? await db('task_comments').whereIn('task_id', taskIds).orderBy('created_at', 'asc')
      : [];

    const enriched = tasks.map((t) => ({
      ...t,
      is_overdue: t.status !== 'completed' && new Date(t.deadline) < new Date(),
      comments: comments.filter((c) => c.task_id === t.id),
    }));

    res.json({ tasks: enriched, permissions: req.employeePermissions });
  }
);

// Employee: Create self-assigned task
router.post(
  '/my-tasks',
  authenticate,
  requireEmployee,
  requireEmployeePermission('any_monitoring'),
  async (req, res) => {
    const { title, description, start_date, deadline, priority = 'medium' } = req.body;
    if (!title || !start_date || !deadline) {
      return res.status(400).json({ error: 'Title, start date, and deadline are required' });
    }
    const [taskId] = await db('tasks').insert({
      title: String(title).trim(),
      description: description || null,
      start_date: String(start_date).slice(0, 10),
      deadline: toSqlDateTime(deadline),
      priority,
      status: 'not_started',
      progress_percent: 0,
      created_by: null,
    });
    await db('task_assignments').insert({
      task_id: Number(taskId),
      employee_id: req.user!.id,
      assigned_by: null,
    });
    const task = await db('tasks').where({ id: taskId }).first();
    res.status(201).json({ task, message: 'Task created successfully' });
  }
);

// Employee: Update own task status & progress
router.put(
  '/my-tasks/:id/status',
  authenticate,
  requireEmployee,
  requireEmployeePermission('any_monitoring'),
  async (req, res) => {
    const taskId = Number(req.params.id);
    const assignment = await db('task_assignments')
      .where({ task_id: taskId, employee_id: req.user!.id })
      .first();
    if (!assignment) return res.status(403).json({ error: 'Task not assigned to you' });

    const { status, progress_percent } = req.body;
    const allowed = ['not_started', 'in_progress', 'under_review', 'completed', 'overdue'];
    if (status && !allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid task status' });
    }

    const updates: Record<string, any> = { updated_at: toSqlDateTime() };
    if (status) {
      updates.status = status;
      if (status === 'completed') {
        updates.completed_at = toSqlDateTime();
        updates.progress_percent = 100;
      }
    }
    if (progress_percent !== undefined && status !== 'completed') {
      updates.progress_percent = Math.min(100, Math.max(0, Number(progress_percent)));
    }

    await db('tasks').where({ id: taskId }).update(updates);
    const task = await db('tasks').where({ id: taskId }).first();

    if (status === 'completed') {
      const emp = await db('employees').where({ id: req.user!.id }).first();
      await createNotification({
        recipientType: 'admin',
        category: 'task_completion',
        title: 'Task Completed',
        message: `${emp?.name} completed task "${task.title}".`,
        link: '/admin/monitoring',
      });
    }

    res.json({ task });
  }
);

// Employee: Add comment on own task
router.post(
  '/my-tasks/:id/comments',
  authenticate,
  requireEmployee,
  requireEmployeePermission('any_monitoring'),
  async (req, res) => {
    const taskId = Number(req.params.id);
    const assignment = await db('task_assignments')
      .where({ task_id: taskId, employee_id: req.user!.id })
      .first();
    if (!assignment) return res.status(403).json({ error: 'Task not assigned to you' });

    const { comment } = req.body;
    if (!comment) return res.status(400).json({ error: 'Comment text is required' });

    const [id] = await db('task_comments').insert({
      task_id: taskId,
      author_type: 'employee',
      author_id: req.user!.id,
      comment: String(comment).trim(),
    });
    const created = await db('task_comments').where({ id }).first();
    res.status(201).json({ comment: created });
  }
);

export default router;
