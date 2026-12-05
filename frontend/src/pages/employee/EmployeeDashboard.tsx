import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Video, ClipboardList, ArrowRight, Flame } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { EmployeeShell } from './EmployeeShell';

export const EmployeeDashboard: React.FC = () => {
  const { user } = useAuth();
  const [todayAtt, setTodayAtt] = useState<any>(null);
  const [videoData, setVideoData] = useState<any>({ watchedMinutes: 0, totalMinutes: 0, completedCount: 0, totalVideos: 0 });
  const [tasks, setTasks] = useState<any[]>([]);

  useEffect(() => {
    api.get('/attendance/my-today').then((res) => setTodayAtt(res.data));
    api.get('/videos/my-videos').then((res) => setVideoData(res.data)).catch(() => {});
    if (user?.permissions?.work_monitoring_enabled || user?.permissions?.task_monitoring_enabled) {
      api.get('/monitoring/my-tasks').then((res) => setTasks(res.data.tasks || [])).catch(() => {});
    }
  }, [user]);

  const rec = todayAtt?.record;
  const streak = todayAtt?.streak || { currentStreak: 0, longestStreak: 0, checkedInToday: false };

  return (
    <EmployeeShell title={`Welcome, ${user?.name || 'Employee'}`}>
      {/* Snapchat-style Daily Streak Banner */}
      <div className="card p-5 mb-6 bg-gradient-to-r from-orange-500 via-amber-500 to-rose-500 text-white border-0 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center text-3xl shadow-inner">
            🔥
          </div>
          <div>
            <div className="text-xs uppercase tracking-wider font-semibold text-white/85 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" /> Daily Attendance Streak
            </div>
            <div className="text-3xl font-bold mt-0.5">
              {streak.currentStreak} {streak.currentStreak === 1 ? 'Day' : 'Days'} Streak
            </div>
            <div className="text-xs text-white/90 mt-0.5">
              Best Streak: <strong>{streak.longestStreak} days</strong> ·{' '}
              {streak.checkedInToday ? 'Streak secured for today!' : 'Check in today to keep your fire burning!'}
            </div>
          </div>
        </div>
        <Link to="/employee/attendance" className="px-4 py-2 rounded-xl bg-white text-orange-600 font-semibold text-xs hover:bg-orange-50 transition shadow-sm">
          {streak.checkedInToday ? 'View Attendance' : 'Check In Now 🔥'}
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
        <div className="card p-5 border-t-4 border-t-indigo-500">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase text-slate-500">Today's Attendance</span>
            <Clock className="w-5 h-5 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 capitalize">
            {rec ? rec.attendance_status.replace('_', ' ') : 'Not Checked In'}
          </div>
          <div className="text-xs text-slate-500 mt-2 space-y-1">
            <div>Check-In: <strong>{rec?.check_in_time ? new Date(rec.check_in_time).toLocaleTimeString() : '—'}</strong></div>
            <div>Check-Out: <strong>{rec?.check_out_time ? new Date(rec.check_out_time).toLocaleTimeString() : '—'}</strong></div>
            <div>Working Hours: <strong>{rec ? `${(Number(rec.working_minutes || 0) / 60).toFixed(2)}h` : '0.00h'}</strong></div>
          </div>
          <Link to="/employee/attendance" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline">
            Go to Check-In / Check-Out <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="card p-5 border-t-4 border-t-orange-500">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase text-slate-500">Training Videos</span>
            <Video className="w-5 h-5 text-orange-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {videoData.watchedMinutes} / {videoData.totalMinutes} mins
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Completed: <strong>{videoData.completedCount} / {videoData.totalVideos}</strong> videos
          </div>
          <Link to="/employee/videos" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:underline">
            Open Video Checklist <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {(user?.permissions?.work_monitoring_enabled || user?.permissions?.task_monitoring_enabled) && (
          <div className="card p-5 border-t-4 border-t-emerald-500">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase text-slate-500">My Tasks</span>
              <ClipboardList className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold text-slate-900">{tasks.length}</div>
            <div className="text-xs text-slate-500 mt-2">
              Pending: <strong>{tasks.filter((t) => t.status !== 'completed').length}</strong> · Completed: <strong>{tasks.filter((t) => t.status === 'completed').length}</strong>
            </div>
            <Link to="/employee/tasks" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline">
              View & Update Tasks <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>
    </EmployeeShell>
  );
};
