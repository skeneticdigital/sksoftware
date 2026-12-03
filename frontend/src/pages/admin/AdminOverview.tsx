import React, { useEffect, useState } from 'react';
import {
  Users, UserCheck, UserX, Clock, AlertTriangle, ListChecks,
  CheckCircle2, CalendarClock, Award, Briefcase
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar
} from 'recharts';
import api from '../../api/client';
import { AdminShell } from './AdminShell';

export const AdminOverview: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/reports/dashboard-overview')
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <AdminShell title="Admin Dashboard Overview">
        <div className="py-20 text-center text-slate-500">Loading dashboard analytics...</div>
      </AdminShell>
    );
  }

  const c = data?.cards || {};
  const statCards = [
    { label: 'Total Employees', value: c.totalEmployees ?? 0, icon: <Users className="w-5 h-5" />, color: 'bg-indigo-50 text-indigo-600' },
    { label: 'Present Today', value: c.presentToday ?? 0, icon: <UserCheck className="w-5 h-5" />, color: 'bg-emerald-50 text-emerald-600' },
    { label: 'Absent Today', value: c.absentToday ?? 0, icon: <UserX className="w-5 h-5" />, color: 'bg-rose-50 text-rose-600' },
    { label: 'Currently Working', value: c.currentlyWorking ?? 0, icon: <Briefcase className="w-5 h-5" />, color: 'bg-sky-50 text-sky-600' },
    { label: 'Late Employees', value: c.lateEmployees ?? 0, icon: <AlertTriangle className="w-5 h-5" />, color: 'bg-amber-50 text-amber-600' },
    { label: 'Active Tasks', value: c.activeTasks ?? 0, icon: <ListChecks className="w-5 h-5" />, color: 'bg-violet-50 text-violet-600' },
    { label: 'Pending Tasks', value: c.pendingTasks ?? 0, icon: <Clock className="w-5 h-5" />, color: 'bg-orange-50 text-orange-600' },
    { label: 'Completed Tasks', value: c.completedTasks ?? 0, icon: <CheckCircle2 className="w-5 h-5" />, color: 'bg-teal-50 text-teal-600' },
    { label: 'Upcoming Tests', value: c.upcomingTests ?? 0, icon: <CalendarClock className="w-5 h-5" />, color: 'bg-blue-50 text-blue-600' },
    { label: 'Completed Tests', value: c.completedTests ?? 0, icon: <Award className="w-5 h-5" />, color: 'bg-fuchsia-50 text-fuchsia-600' },
  ];

  return (
    <AdminShell title="Admin Dashboard Overview">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-6">
        {statCards.map((s) => (
          <div key={s.label} className="card p-4 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">{s.label}</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{s.value}</div>
            </div>
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${s.color}`}>
              {s.icon}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="card p-5">
          <h2 className="font-semibold text-slate-900 mb-4">7-Day Attendance Trend</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.attendanceTrend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Area type="monotone" dataKey="present" stroke="#4f46e5" fill="#e0e7ff" name="Present" />
                <Area type="monotone" dataKey="late" stroke="#f59e0b" fill="#fef3c7" name="Late" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-slate-900 mb-4">Department-wise Employees</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.departmentStats || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} name="Employees" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h2 className="font-semibold text-slate-900 mb-3">Recent Attendance Activity</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b">
                  <th className="pb-2">Employee</th>
                  <th className="pb-2">Date</th>
                  <th className="pb-2">Check-In</th>
                  <th className="pb-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.recentAttendance || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">No attendance records yet.</td>
                  </tr>
                ) : (
                  data.recentAttendance.map((r: any) => (
                    <tr key={r.id}>
                      <td className="py-2.5 font-medium">{r.employee_name} <span className="text-xs text-slate-400">({r.employee_code})</span></td>
                      <td className="py-2.5 text-slate-600">{r.attendance_date}</td>
                      <td className="py-2.5 text-slate-600">{r.check_in_time ? new Date(r.check_in_time).toLocaleTimeString() : '-'}</td>
                      <td className="py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          r.attendance_status === 'present' ? 'bg-emerald-50 text-emerald-700' :
                          r.attendance_status === 'late' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {r.attendance_status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-slate-900 mb-3">Recent Examination Results</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b">
                  <th className="pb-2">Employee</th>
                  <th className="pb-2">Test</th>
                  <th className="pb-2">Score</th>
                  <th className="pb-2">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.recentExamResults || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">No completed tests yet.</td>
                  </tr>
                ) : (
                  data.recentExamResults.map((r: any) => (
                    <tr key={r.id}>
                      <td className="py-2.5 font-medium">{r.employee_name}</td>
                      <td className="py-2.5 text-slate-600">{r.test_name}</td>
                      <td className="py-2.5 font-medium">{r.total_marks_obtained} / {r.total_marks}</td>
                      <td className="py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          r.passed ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}>
                          {r.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminShell>
  );
};
