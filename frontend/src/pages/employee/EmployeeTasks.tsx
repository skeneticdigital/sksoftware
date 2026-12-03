import React, { useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import api from '../../api/client';
import { EmployeeShell } from './EmployeeShell';

export const EmployeeTasks: React.FC<{ title?: string }> = ({ title = 'My Tasks & Work Monitoring' }) => {
  const [tasks, setTasks] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [commentText, setCommentText] = useState<Record<number, string>>({});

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
      {error ? (
        <div className="card p-8 text-center text-rose-600 font-medium">{error}</div>
      ) : tasks.length === 0 ? (
        <div className="card p-10 text-center text-slate-400">No tasks currently assigned to you.</div>
      ) : (
        <div className="space-y-4">
          {tasks.map((t) => (
            <div key={t.id} className="card p-5">
              <div className="flex flex-wrap justify-between items-start gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900">{t.title}</h3>
                    <span className="px-2 py-0.5 rounded-full text-xs bg-indigo-50 text-indigo-700 font-medium">{t.priority}</span>
                  </div>
                  <p className="text-sm text-slate-600 mt-1">{t.description}</p>
                  <div className="text-xs text-slate-500 mt-2">
                    Start: {t.start_date} · Deadline: <strong>{new Date(t.deadline).toLocaleString()}</strong>
                  </div>
                </div>

                <div className="flex flex-col gap-2 w-56">
                  <select
                    className="input text-xs"
                    value={t.status}
                    onChange={(e) => updateTask(t.id, e.target.value, e.target.value === 'completed' ? 100 : t.progress_percent)}
                  >
                    <option value="not_started">Not Started</option>
                    <option value="in_progress">In Progress</option>
                    <option value="under_review">Under Review</option>
                    <option value="completed">Completed</option>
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
    </EmployeeShell>
  );
};
