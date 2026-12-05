import React, { useEffect, useState } from 'react';
import { Clock, CheckCircle2, ExternalLink, PlayCircle } from 'lucide-react';
import api from '../../api/client';
import { EmployeeShell } from './EmployeeShell';

export const EmployeeVideos: React.FC = () => {
  const [data, setData] = useState<any>({
    videos: [],
    watchedMinutes: 0,
    totalMinutes: 0,
    completedCount: 0,
    totalVideos: 0,
  });

  const loadVideos = async () => {
    const res = await api.get('/videos/my-videos');
    setData(res.data);
  };

  useEffect(() => {
    loadVideos();
  }, []);

  const updateStatus = async (videoId: number, status: string) => {
    await api.put(`/videos/my-videos/${videoId}`, { status });
    loadVideos();
  };

  const pct = data.totalMinutes > 0 ? Math.round((data.watchedMinutes / data.totalMinutes) * 100) : 0;

  return (
    <EmployeeShell title="My Training Videos">
      {/* Watch-Time Counter Banner */}
      <div className="card p-5 mb-6 bg-gradient-to-r from-indigo-600 via-violet-600 to-orange-500 text-white border-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-wider text-white/80 font-semibold">Watch-Time Progress</div>
            <div className="text-3xl font-bold mt-1 flex items-center gap-2.5">
              <Clock className="w-7 h-7" />
              <span>
                {data.watchedMinutes} / {data.totalMinutes} minutes
              </span>
            </div>
            <div className="text-xs text-white/90 mt-1">
              {data.completedCount} of {data.totalVideos} videos completed ({pct}%)
            </div>
          </div>

          <div className="w-full sm:w-64">
            <div className="h-3 bg-white/25 rounded-full overflow-hidden">
              <div className="h-full bg-white rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Video Checklist */}
      <div className="space-y-3">
        {data.videos.length === 0 ? (
          <div className="card p-10 text-center text-slate-400">No training videos assigned yet.</div>
        ) : (
          data.videos.map((v: any) => {
            const isDone = v.status === 'completed';
            return (
              <div
                key={v.id}
                className={`card p-4 flex flex-wrap items-center justify-between gap-4 transition ${
                  isDone ? 'border-emerald-200 bg-emerald-50/30' : ''
                }`}
              >
                <div className="flex items-start gap-3.5 flex-1 min-w-[240px]">
                  <input
                    type="checkbox"
                    checked={isDone}
                    onChange={(e) => updateStatus(v.id, e.target.checked ? 'completed' : 'not_started')}
                    className="mt-1 w-5 h-5 rounded accent-emerald-600 cursor-pointer shrink-0"
                    title="Tick to mark video completed"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-semibold text-sm ${isDone ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                        {v.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700">
                        {v.category}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-orange-50 text-orange-700">
                        {v.duration_minutes} mins
                      </span>
                    </div>
                    {v.description && <p className="text-xs text-slate-500 mt-1">{v.description}</p>}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {v.video_url && (
                    <a
                      href={v.video_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary text-xs py-1.5 px-3"
                    >
                      <PlayCircle className="w-3.5 h-3.5 text-indigo-600" /> Watch <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <select
                    value={v.status}
                    onChange={(e) => updateStatus(v.id, e.target.value)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer focus:outline-none ${
                      v.status === 'completed'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : v.status === 'in_progress'
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    <option value="not_started">Not Started</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                  {isDone && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
                </div>
              </div>
            );
          })
        )}
      </div>
    </EmployeeShell>
  );
};
