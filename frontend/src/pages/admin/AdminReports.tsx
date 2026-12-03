import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import api, { API_BASE } from '../../api/client';
import { AdminShell } from './AdminShell';
import { DateDropdown } from '../../components/DateTimeDropdowns';
import { StatusBadge } from '../../components/StatusBadge';

const REPORT_TYPES = [
  { value: 'daily', label: 'Daily Attendance Report' },
  { value: 'weekly', label: 'Weekly Attendance Report' },
  { value: 'monthly', label: 'Monthly Attendance Report' },
  { value: 'employee', label: 'Employee Attendance Report' },
  { value: 'late_arrival', label: 'Late Arrival Report' },
  { value: 'working_hours', label: 'Working Hours Report' },
  { value: 'task_performance', label: 'Task Performance Report' },
  { value: 'test_performance', label: 'Test Performance Report' },
];

export const AdminReports: React.FC = () => {
  const [type, setType] = useState('monthly');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [preview, setPreview] = useState<{ title: string; rows: any[] }>({ title: '', rows: [] });

  const loadPreview = async () => {
    const { data } = await api.get('/reports/preview', { params: { type, from: from || undefined, to: to || undefined } });
    setPreview(data);
  };

  useEffect(() => {
    loadPreview();
  }, [type, from, to]);

  const exportFile = (fmt: 'excel' | 'pdf') => {
    const token = localStorage.getItem('sk_token');
    const qs = new URLSearchParams({ type, ...(from && { from }), ...(to && { to }) }).toString();
    fetch(`${API_BASE}/api/reports/export/${fmt}?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${type}-report.${fmt === 'excel' ? 'xlsx' : 'pdf'}`;
        a.click();
      });
  };

  const headers = preview.rows.length > 0 ? Object.keys(preview.rows[0]) : [];

  return (
    <AdminShell title="Reports & Analytics">
      <div className="card p-5 mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-3">
          <div>
            <label className="label">Report Type</label>
            <select className="input w-64" value={type} onChange={(e) => setType(e.target.value)}>
              {REPORT_TYPES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <div className="w-56">
            <label className="label">From Date</label>
            <DateDropdown value={from} onChange={setFrom} allowEmpty />
          </div>
          <div className="w-56">
            <label className="label">To Date</label>
            <DateDropdown value={to} onChange={setTo} allowEmpty />
          </div>
        </div>

        <div className="flex gap-2">
          <button onClick={() => exportFile('excel')} className="btn-primary bg-emerald-600 hover:bg-emerald-700">
            <FileSpreadsheet className="w-4 h-4" /> Export Excel
          </button>
          <button onClick={() => exportFile('pdf')} className="btn-primary">
            <FileText className="w-4 h-4" /> Export PDF
          </button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex justify-between items-center">
          <h2 className="font-semibold text-sm">{preview.title || 'Report Preview'}</h2>
          <span className="text-xs text-slate-500 flex items-center gap-1"><Download className="w-3.5 h-3.5" /> {preview.rows.length} rows</span>
        </div>
        <div className="overflow-x-auto">
          {preview.rows.length === 0 ? (
            <div className="p-10 text-center text-slate-400 text-sm">No records found for this report criteria.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left uppercase text-slate-600">
                <tr>
                  {headers.map((h) => <th key={h} className="px-4 py-3">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preview.rows.slice(0, 100).map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/60">
                    {headers.map((h) => {
                      const isStatusCol = /status|passed|priority/i.test(h);
                      return (
                        <td key={h} className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                          {isStatusCol ? <StatusBadge value={row[h]} /> : String(row[h] ?? '-')}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AdminShell>
  );
};
