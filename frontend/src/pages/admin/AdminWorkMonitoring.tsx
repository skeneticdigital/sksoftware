import React, { useEffect, useState } from 'react';
import { Plus, MessageSquare, X, Trash2 } from 'lucide-react';
import api from '../../api/client';
import { AdminShell } from './AdminShell';
import { DateDropdown, DateTimeDropdown } from '../../components/DateTimeDropdowns';

export const AdminWorkMonitoring: React.FC = () => {
  const [tab, setTab] = useState<'permissions' | 'tasks' | 'reports'>('permissions');
  const [empPerms, setEmpPerms] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [commentText, setCommentText] = useState<Record<number, string>>({});

  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    employee_id: '',
    start_date: new Date().toISOString().slice(0, 10),
    deadline: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
    priority: 'medium',
  });

  const loadAll = async () => {
    const [pRes, tRes, rRes] = await Promise.all([
      api.get('/monitoring/permissions'),
      api.get('/monitoring/tasks'),
      api.get('/monitoring/reports'),
    ]);
    setEmpPerms(pRes.data.employees || []);
    setTasks(tRes.data.tasks || []);
    setReports(rRes.data.report || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const [savingPermId, setSavingPermId] = useState<number | null>(null);

  const togglePerm = async (emp: any, field: 'work_monitoring_enabled' | 'task_monitoring_enabled') => {
    if (savingPermId === emp.id) return;
    setSavingPermId(emp.id);
    const nextWork = field === 'work_monitoring_enabled' ? !Boolean(emp.work_monitoring_enabled) : Boolean(emp.work_monitoring_enabled);
    const nextTask = field === 'task_monitoring_enabled' ? !Boolean(emp.task_monitoring_enabled) : Boolean(emp.task_monitoring_enabled);

    // Optimistic update so toggle responds immediately & accurately
    setEmpPerms((prev) =>
      prev.map((row) =>
        row.id === emp.id
          ? { ...row, work_monitoring_enabled: nextWork, task_monitoring_enabled: nextTask }
          : row
      )
    );

    try {
      await api.put(`/monitoring/permissions/${emp.id}`, {
        work_monitoring_enabled: nextWork,
        task_monitoring_enabled: nextTask,
      });
    } catch {
      loadAll();
    } finally {
      setSavingPermId(null);
    }
  };

  const createTask = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/monitoring/tasks', taskForm);
    setShowTaskModal(false);
    setTaskForm({ ...taskForm, title: '', description: '' });
    loadAll();
  };

  const updateTaskStatus = async (taskId: number, status: string) => {
    await api.put(`/monitoring/tasks/${taskId}`, {
      status,
      ...(status === 'completed' ? { progress_percent: 100 } : {}),
    });
    loadAll();
  };

  const deleteTask = async (taskId: number) => {
    if (!confirm('Delete this task?')) return;
    await api.delete(`/monitoring/tasks/${taskId}`);
    loadAll();
  };

  const addComment = async (taskId: number) => {
    const text = commentText[taskId];
    if (!text?.trim()) return;
    await api.post(`/monitoring/tasks/${taskId}/comments`, { comment: text });
    setCommentText({ ...commentText, [taskId]: '' });
    loadAll();
  };

  return (
    <AdminShell title="Work & Task Monitoring (Admin-Controlled Access)">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex gap-2">
          {[
            { id: 'permissions', label: 'User Access Control' },
            { id: 'tasks', label: 'Assigned Tasks & Progress' },
            { id: 'reports', label: 'User Work Reports' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${
                tab === t.id ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button onClick={() => setShowTaskModal(true)} className="btn-primary">
          <Plus className="w-4 h-4" /> Assign Task
        </button>
      </div>

      {tab === 'permissions' && (
        <div className="card overflow-hidden">
          <div className="p-4 bg-indigo-50/60 border-b border-indigo-100 text-xs text-indigo-800">
            By default, Work Monitoring and Task Monitoring are hidden from employees. Enable them individually below — backend APIs enforce these permissions on every request.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gradient-to-r from-indigo-50/70 to-orange-50/50 text-left text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3 text-center">Work Monitoring</th>
                  <th className="px-4 py-3 text-center">Task Monitoring</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {empPerms.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="font-medium">{emp.name}</div>
                      <div className="text-xs text-slate-500">{emp.employee_code} · {emp.email}</div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        disabled={savingPermId === emp.id}
                        onClick={() => togglePerm(emp, 'work_monitoring_enabled')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                          Boolean(emp.work_monitoring_enabled)
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${Boolean(emp.work_monitoring_enabled) ? 'bg-white' : 'bg-slate-400'}`} />
                        {Boolean(emp.work_monitoring_enabled) ? 'ON' : 'OFF'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        disabled={savingPermId === emp.id}
                        onClick={() => togglePerm(emp, 'task_monitoring_enabled')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                          Boolean(emp.task_monitoring_enabled)
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${Boolean(emp.task_monitoring_enabled) ? 'bg-white' : 'bg-slate-400'}`} />
                        {Boolean(emp.task_monitoring_enabled) ? 'ON' : 'OFF'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'tasks' && (
        <div className="space-y-4">
          {tasks.length === 0 ? (
            <div className="card p-10 text-center text-slate-400">No tasks assigned yet. Click "Assign Task" to create one.</div>
          ) : (
            tasks.map((t) => (
              <div key={t.id} className="card p-5">
                <div className="flex flex-wrap justify-between items-start gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900">{t.title}</h3>
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">{t.priority}</span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        t.status === 'completed' ? 'bg-emerald-50 text-emerald-700' :
                        t.is_overdue ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'
                      }`}>
                        {t.status.replace('_', ' ')} {t.is_overdue ? '(OVERDUE)' : ''}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 mt-1">{t.description}</p>
                    <div className="text-xs text-slate-500 mt-2">
                      Assigned to: <strong>{t.assigned_employee_name} ({t.employee_code})</strong> · Due: {new Date(t.deadline).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <select
                      value={t.status}
                      onChange={(e) => updateTaskStatus(t.id, e.target.value)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer focus:outline-none ${
                        t.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : t.status === 'in_progress'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : t.status === 'overdue'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      <option value="not_started">To Do</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="overdue">Overdue</option>
                    </select>
                    <button
                      onClick={() => deleteTask(t.id)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                      title="Delete Task"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Comments */}
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="space-y-1.5 mb-2">
                    {(t.comments || []).map((c: any) => (
                      <div key={c.id} className="text-xs bg-slate-50 px-3 py-1.5 rounded-lg">
                        <span className="font-semibold uppercase text-indigo-700">{c.author_type}:</span> {c.comment}
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      className="input text-xs"
                      placeholder="Add admin feedback or comment..."
                      value={commentText[t.id] || ''}
                      onChange={(e) => setCommentText({ ...commentText, [t.id]: e.target.value })}
                    />
                    <button onClick={() => addComment(t.id)} className="btn-secondary text-xs">
                      <MessageSquare className="w-3.5 h-3.5" /> Send
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
              <thead className="bg-gradient-to-r from-indigo-50/70 to-orange-50/50 text-left text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Total Tasks</th>
                  <th className="px-4 py-3">Completed</th>
                  <th className="px-4 py-3">Pending</th>
                  <th className="px-4 py-3">Overdue</th>
                  <th className="px-4 py-3">Avg Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium">{r.name} ({r.employee_code})</td>
                  <td className="px-4 py-3">{r.totalTasks}</td>
                  <td className="px-4 py-3 text-emerald-700 font-medium">{r.completedTasks}</td>
                  <td className="px-4 py-3 text-amber-700">{r.pendingTasks}</td>
                  <td className="px-4 py-3 text-rose-600 font-medium">{r.overdueTasks}</td>
                  <td className="px-4 py-3 font-semibold">{r.averageProgress}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showTaskModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">Assign New Task</h2>
              <button onClick={() => setShowTaskModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={createTask} className="space-y-3.5">
              <div>
                <label className="label">Task Title</label>
                <input className="input" value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} required />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea className="input" rows={3} value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">Assign To User</label>
                  <select className="input" value={taskForm.employee_id} onChange={(e) => setTaskForm({ ...taskForm, employee_id: e.target.value })} required>
                    <option value="">Select User</option>
                    {empPerms.map((e) => <option key={e.id} value={e.id}>{e.employee_code} - {e.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Priority</label>
                  <select className="input" value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Start Date</label>
                <DateDropdown value={taskForm.start_date} onChange={(val) => setTaskForm({ ...taskForm, start_date: val })} />
              </div>
              <div>
                <label className="label">Deadline (Date & Time)</label>
                <DateTimeDropdown value={taskForm.deadline} onChange={(val) => setTaskForm({ ...taskForm, deadline: val })} />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowTaskModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Assign Task</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
};
