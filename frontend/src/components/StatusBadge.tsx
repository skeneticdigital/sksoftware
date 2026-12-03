import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  // Attendance & Location
  verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  present: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  late: 'bg-orange-50 text-orange-700 border-orange-200',
  half_day: 'bg-amber-50 text-amber-700 border-amber-200',
  absent: 'bg-rose-50 text-rose-700 border-rose-200',
  on_leave: 'bg-sky-50 text-sky-700 border-sky-200',
  outside_radius: 'bg-rose-50 text-rose-700 border-rose-200',
  gps_unavailable: 'bg-slate-100 text-slate-700 border-slate-200',
  spoof_suspected: 'bg-rose-100 text-rose-800 border-rose-300',
  manual_override: 'bg-violet-50 text-violet-700 border-violet-200',
  // Tasks
  not_started: 'bg-slate-100 text-slate-700 border-slate-200',
  in_progress: 'bg-blue-50 text-blue-700 border-blue-200',
  under_review: 'bg-violet-50 text-violet-700 border-violet-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  // Priority
  low: 'bg-slate-100 text-slate-600 border-slate-200',
  medium: 'bg-sky-50 text-sky-700 border-sky-200',
  high: 'bg-orange-50 text-orange-700 border-orange-200',
  urgent: 'bg-rose-50 text-rose-700 border-rose-200',
  // Exams & General
  submitted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  auto_submitted: 'bg-amber-50 text-amber-700 border-amber-200',
  terminated: 'bg-rose-50 text-rose-700 border-rose-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  inactive: 'bg-slate-100 text-slate-600 border-slate-200',
  pass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  passed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  fail: 'bg-rose-50 text-rose-700 border-rose-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const StatusBadge: React.FC<{ value: any }> = ({ value }) => {
  if (value === null || value === undefined || value === '') return <span className="text-slate-400">-</span>;
  const raw = typeof value === 'boolean' ? (value ? 'passed' : 'failed') : String(value);
  const key = raw.toLowerCase().trim().replace(/\s+/g, '_');
  const style = STATUS_STYLES[key] || 'bg-indigo-50 text-indigo-700 border-indigo-200';
  const label = raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${style}`}>
      {label}
    </span>
  );
};
