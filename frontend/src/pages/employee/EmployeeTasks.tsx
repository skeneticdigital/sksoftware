import React, { useEffect, useState } from 'react';
import { MessageSquare, Plus, X } from 'lucide-react';
import api from '../../api/client';
import { EmployeeShell } from './EmployeeShell';
import { DateDropdown, DateTimeDropdown } from '../../components/DateTimeDropdowns';

export const EmployeeTasks: React.FC<{ title?: string }> = ({ title = 'My Tasks & Work Monitoring' }) => {
  const [tasks, setTasks] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [commentText, setCommentText] = useState<Record<number, string>>({});
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    start_date: new Date().toISOString().slice(0, 10),
    deadline: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 16),
    priority: 'medium',
  });

  const loadTasks = async () => {
    try {
      const { data } = await api.get('/monitoring/my-tasks');
      setTasks(data.tasks || []);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.error || 'You do not have permission to access this module.');
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const createSelfTask = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/monitoring/my-tasks', form);
    setShowCreate(false);
    setForm({ ...form, title: '', description: '' });
    loadTasks();
  };

  const updateTask = async (taskId: number, status: string, progress_percent: number) => {
    await api.put(`/monitoring/my-tasks/${taskId}/status`, { status, progress_percent });
    loadTasks();
  };

  const addComment = async (taskId: number) => {
    const text = commentText[taskId];
    if (!text?.trim()) return;
    await api.post(`/monitoring/my-tasks/${taskId}/comments`, { comment: text });
    setCommentText({ ...commentText, [taskId]: '' });
    loadTasks();
  };

  return (
    <EmployeeShell title={title}>
      {!error && (
        <div className="flex justify-between items-center mb-5">
          <p className="text-sm text-slate-500">Manage tasks assigned to you or add your own tasks.</p>
          <button onClick={() => setShowCreate(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Add My Task
          </button>
        </div>
      )}

      {error ? (
        <div className="card p-8 text-center text-rose-600 font-medium">{error}</div>
      ) : tasks.length === 0 ? (
        <div className="card p-10 text-center text-slate-400">No tasks currently assigned to you. Click "Add My Task" to create one.</div>
      ) : (
        <div className="space-y-4">
          {tasks.map((t) => (
            <div key={t.id} className={`card p-5 ${t.status === 'overdue' ? 'border-rose-200 bg-rose-50/20' : ''}`}>
              <div className="flex flex-wrap justify-between items-start gap-4">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-slate-900">{t.title}</h3>
                    <span className="px-2 py-0.5 rounded-full text-xs bg-indigo-50 text-indigo-700 font-medium">{t.priority}</span>
                    {t.status === 'overdue' && (
                      <span className="px-2 py-0.5 rounded-full text-xs bg-rose-100 text-rose-700 font-semibold">Overdue</span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 mt-1">{t.description}</p>
                  <div className="text-xs text-slate-500 mt-2">
                    Start: {t.start_date} · Deadline: <strong>{new Date(t.deadline).toLocaleString()}</strong>
                  </div>
                </div>

                <div className="flex flex-col gap-2 w-56">
                  <select
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer focus:outline-none ${
                      t.status === 'completed'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : t.status === 'in_progress'
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : t.status === 'overdue'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                    value={t.status}
                    onChange={(e) => updateTask(t.id, e.target.value, e.target.value === 'completed' ? 100 : t.progress_percent)}
                  >
                    <option value="not_started">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="overdue">Overdue</option>
                  </select>
                  <div>
                    <div className="flex justify-between text-xs text-slate-500 mb-1">
                      <span>Progress</span>
                      <span className="font-semibold">{t.progress_percent}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={t.progress_percent}
                      onChange={(e) => updateTask(t.id, t.status, Number(e.target.value))}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                </div>
              </div>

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
                    placeholder="Add update or comment..."
                    value={commentText[t.id] || ''}
                    onChange={(e) => setCommentText({ ...commentText, [t.id]: e.target.value })}
                  />
                  <button onClick={() => addComment(t.id)} className="btn-secondary text-xs">
                    <MessageSquare className="w-3.5 h-3.5" /> Post
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">Add My Task</h2>
              <button onClick={() => setShowCreate(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={createSelfTask} className="space-y-3.5">
              <div>
                <label className="label">Task Title</label>
                <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea className="input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div>
                <label className="label">Priority</label>
                <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="label">Start Date</label>
                <DateDropdown value={form.start_date} onChange={(val) => setForm({ ...form, start_date: val })} />
              </div>
              <div>
                <label className="label">Deadline (Date & Time)</label>
                <DateTimeDropdown value={form.deadline} onChange={(val) => setForm({ ...form, deadline: val })} />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Create Task</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </EmployeeShell>
  );
};
