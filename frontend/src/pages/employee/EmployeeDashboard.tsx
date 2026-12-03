import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, FileCheck2, ClipboardList, ArrowRight } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { EmployeeShell } from './EmployeeShell';

export const EmployeeDashboard: React.FC = () => {
  const { user } = useAuth();
  const [todayAtt, setTodayAtt] = useState<any>(null);
  const [tests, setTests] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);

  useEffect(() => {
    api.get('/attendance/my-today').then((res) => setTodayAtt(res.data));
    api.get('/tests/my-tests').then((res) => setTests(res.data.tests || []));
    if (user?.permissions?.work_monitoring_enabled || user?.permissions?.task_monitoring_enabled) {
      api.get('/monitoring/my-tasks').then((res) => setTasks(res.data.tasks || [])).catch(() => {});
    }
  }, [user]);

  const rec = todayAtt?.record;

  return (
    <EmployeeShell title={`Welcome, ${user?.name || 'Employee'}`}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase text-slate-500">Today's Attendance</span>
            <Clock className="w-5 h-5 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 capitalize">
            {rec ? rec.attendance_status : 'Not Checked In'}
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

        <div className="card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase text-slate-500">Assigned Tests</span>
            <FileCheck2 className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{tests.length}</div>
          <div className="text-xs text-slate-500 mt-2">
            Active now: <strong>{tests.filter((t) => t.phase === 'active').length}</strong> · Upcoming: <strong>{tests.filter((t) => t.phase === 'upcoming').length}</strong>
          </div>
          <Link to="/employee/tests" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline">
            Open Examination Portal <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {(user?.permissions?.work_monitoring_enabled || user?.permissions?.task_monitoring_enabled) && (
          <div className="card p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase text-slate-500">My Tasks</span>
              <ClipboardList className="w-5 h-5 text-amber-600" />
            </div>
            <div className="text-2xl font-bold text-slate-900">{tasks.length}</div>
            <div className="text-xs text-slate-500 mt-2">
              Pending: <strong>{tasks.filter((t) => t.status !== 'completed').length}</strong> · Completed: <strong>{tasks.filter((t) => t.status === 'completed').length}</strong>
            </div>
            <Link to="/employee/tasks" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-amber-600 hover:underline">
              View & Update Tasks <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-slate-900 mb-3">Upcoming & Active Examinations</h2>
        {tests.length === 0 ? (
          <div className="text-sm text-slate-400 py-6 text-center">No tests assigned to you yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {tests.slice(0, 5).map((t) => (
              <div key={t.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-sm text-slate-900">{t.name}</div>
                  <div className="text-xs text-slate-500">
                    {new Date(t.start_time).toLocaleString()} · {t.duration_minutes} mins · {t.total_marks} marks
                  </div>
                </div>
                <Link to="/employee/tests" className="btn-secondary text-xs py-1.5 px-3">View</Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </EmployeeShell>
  );
};
