import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Video, Clock, Users, ExternalLink, X } from 'lucide-react';
import api from '../../api/client';
import { AdminShell } from './AdminShell';

export const AdminVideos: React.FC = () => {
  const [data, setData] = useState<any>({ videos: [], totalMinutes: 0, totalVideos: 0, employeeSummary: [] });
  const [showModal, setShowModal] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    video_url: '',
    duration_minutes: 0,
    category: 'General',
  });

  const detectDuration = async (url: string) => {
    const trimmed = url.trim();
    if (!trimmed) return;
    setDetecting(true);
    try {
      // Direct video file (.mp4 / .webm / .mov) -> browser metadata detection
      if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(trimmed)) {
        const vid = document.createElement('video');
        vid.preload = 'metadata';
        vid.src = trimmed;
        await new Promise<void>((resolve, reject) => {
          vid.onloadedmetadata = () => {
            const mins = Math.max(1, Math.round(vid.duration / 60));
            setForm((f) => ({ ...f, duration_minutes: mins }));
            resolve();
          };
          vid.onerror = () => reject(new Error('Could not read video metadata'));
        });
      } else {
        // YouTube or web URL -> backend duration extractor
        const { data: res } = await api.post('/videos/admin/fetch-duration', { video_url: trimmed });
        if (res.duration_minutes) {
          setForm((f) => ({
            ...f,
            duration_minutes: res.duration_minutes,
            title: f.title || res.title || '',
          }));
        }
      }
    } catch {
      // user can still enter duration manually
    } finally {
      setDetecting(false);
    }
  };

  const loadAll = async () => {
    const res = await api.get('/videos/admin');
    setData(res.data);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/videos/admin', form);
    setShowModal(false);
    setForm({ title: '', description: '', video_url: '', duration_minutes: 20, category: 'Training' });
    loadAll();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this video?')) return;
    await api.delete(`/videos/admin/${id}`);
    loadAll();
  };

  return (
    <AdminShell title="Videos & Watch-Time">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="card p-4 border-t-4 border-t-indigo-500 bg-indigo-50/30 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Total Videos</div>
            <div className="text-2xl font-bold text-indigo-700 mt-1">{data.totalVideos}</div>
          </div>
          <Video className="w-7 h-7 text-indigo-500" />
        </div>
        <div className="card p-4 border-t-4 border-t-orange-500 bg-orange-50/30 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Total Watch Time</div>
            <div className="text-2xl font-bold text-orange-700 mt-1">{data.totalMinutes} mins</div>
          </div>
          <Clock className="w-7 h-7 text-orange-500" />
        </div>
        <div className="card p-4 border-t-4 border-t-emerald-500 bg-emerald-50/30 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">Tracked Users</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">{data.employeeSummary.length}</div>
          </div>
          <Users className="w-7 h-7 text-emerald-500" />
        </div>
      </div>

      <div className="flex justify-between items-center mb-4">
        <h2 className="font-bold text-slate-900">Video Library ({data.totalVideos} videos · {data.totalMinutes} mins)</h2>
        <button onClick={() => setShowModal(true)} className="btn-primary">
          <Plus className="w-4 h-4" /> Add Video
        </button>
      </div>

      <div className="card overflow-hidden mb-6">
        <table className="w-full text-sm">
          <thead className="bg-gradient-to-r from-indigo-50/70 to-orange-50/50 text-left text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Video Title</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Duration</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.videos.map((v: any) => (
              <tr key={v.id} className="hover:bg-slate-50/60">
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{v.title}</div>
                  {v.description && <div className="text-xs text-slate-500">{v.description}</div>}
                </td>
                <td className="px-4 py-3">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">{v.category}</span>
                </td>
                <td className="px-4 py-3 font-semibold text-orange-700 whitespace-nowrap">{v.duration_minutes} mins</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {v.video_url && (
                    <a href={v.video_url} target="_blank" rel="noreferrer" className="inline-flex p-1.5 text-indigo-600 hover:bg-indigo-50 rounded mr-1">
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  <button onClick={() => handleDelete(v.id)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 font-semibold text-sm">User Video Completion Progress</div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Completed Videos</th>
              <th className="px-4 py-3">Watched / Total Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.employeeSummary.map((emp: any) => (
              <tr key={emp.id}>
                <td className="px-4 py-3 font-medium">{emp.name} <span className="text-xs text-slate-400">({emp.employee_code})</span></td>
                <td className="px-4 py-3">{emp.completedCount} / {emp.totalVideos}</td>
                <td className="px-4 py-3 font-semibold text-emerald-700">{emp.watchedMinutes} / {emp.totalMinutes} minutes</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">Add Training Video</h2>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="label">Video URL (Auto-detects duration)</label>
                <div className="flex gap-2">
                  <input
                    className="input flex-1"
                    placeholder="Paste YouTube or .mp4 video link..."
                    value={form.video_url}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm({ ...form, video_url: val });
                      if (/^https?:\/\/.+/.test(val.trim())) {
                        detectDuration(val);
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={detecting || !form.video_url}
                    onClick={() => detectDuration(form.video_url)}
                    className="btn-secondary text-xs whitespace-nowrap"
                  >
                    {detecting ? 'Detecting...' : 'Auto-Detect'}
                  </button>
                </div>
              </div>
              <div>
                <label className="label">Video Title</label>
                <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Duration (Minutes) {detecting && '— detecting...'}</label>
                  <input type="number" min={1} className="input" value={form.duration_minutes || ''} onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })} required />
                </div>
                <div>
                  <label className="label">Category</label>
                  <input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Add Video</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
};
