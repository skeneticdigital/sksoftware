import React, { useEffect, useState } from 'react';
import { Save, Lock, ShieldAlert } from 'lucide-react';
import api from '../../api/client';
import { AdminShell } from './AdminShell';
import { PasswordInput } from '../../components/PasswordInput';

const DEFAULT_EMPLOYEE_MODULES = {
  dashboard: true,
  attendance: true,
  tasks: true,
  work_monitoring: true,
  tests: true,
  profile: true,
};

export const AdminSettings: React.FC = () => {
  const [settings, setSettings] = useState<any>({
    company_name: 'SKSoftware Technologies',
    company_address: '',
    weekly_holidays: 'Sat,Sun',
    annual_leave_quota: 18,
    default_exam_allowed_violations: 0,
    default_exam_violation_action: 'terminate',
    email_notifications_enabled: false,
    in_app_notifications_enabled: true,
  });
  const [empModules, setEmpModules] = useState<Record<string, boolean>>(DEFAULT_EMPLOYEE_MODULES);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.get('/settings/company').then((res) => {
      if (res.data.settings) {
        setSettings(res.data.settings);
        if (res.data.settings.employee_visible_modules) {
          try {
            setEmpModules({ ...DEFAULT_EMPLOYEE_MODULES, ...JSON.parse(res.data.settings.employee_visible_modules) });
          } catch {
            // keep defaults
          }
        }
      }
    });
    api.get('/settings/audit-logs').then((res) => setAuditLogs(res.data.logs || []));
  }, []);

  const saveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(settings).forEach(([k, v]) => {
      if (v !== null && v !== undefined && k !== 'id' && k !== 'updated_at' && k !== 'company_logo' && k !== 'employee_visible_modules') {
        fd.append(k, String(v));
      }
    });
    fd.append('employee_visible_modules', JSON.stringify(empModules));
    if (logoFile) fd.append('company_logo', logoFile);
    await api.put('/settings/company', fd);
    setMsg('Company & Employee Dashboard visibility settings saved successfully.');
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/admin/change-password', pwForm);
      setMsg('Admin password updated successfully.');
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err: any) {
      alert(err.response?.data?.error || 'Password update failed');
    }
  };

  return (
    <AdminShell title="System Settings & Security">
      {msg && <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="card p-6">
          <h2 className="font-bold text-slate-900 mb-4">Company & Examination Defaults</h2>
          <form onSubmit={saveCompany} className="space-y-3">
            <div>
              <label className="label">Company Name</label>
              <input className="input" value={settings.company_name || ''} onChange={(e) => setSettings({ ...settings, company_name: e.target.value })} />
            </div>
            <div>
              <label className="label">Company Address</label>
              <textarea className="input" rows={2} value={settings.company_address || ''} onChange={(e) => setSettings({ ...settings, company_address: e.target.value })} />
            </div>
            <div>
              <label className="label">Company Logo</label>
              <input type="file" accept="image/*" className="input" onChange={(e) => setLogoFile(e.target.files?.[0] || null)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Weekly Holidays</label>
                <input className="input" value={settings.weekly_holidays || ''} onChange={(e) => setSettings({ ...settings, weekly_holidays: e.target.value })} />
              </div>
              <div>
                <label className="label">Annual Leave Quota</label>
                <input type="number" className="input" value={settings.annual_leave_quota || 18} onChange={(e) => setSettings({ ...settings, annual_leave_quota: Number(e.target.value) })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Default Allowed Exam Violations</label>
                <input type="number" min={0} className="input" value={settings.default_exam_allowed_violations ?? 0} onChange={(e) => setSettings({ ...settings, default_exam_allowed_violations: Number(e.target.value) })} />
              </div>
              <div>
                <label className="label">Default Violation Action</label>
                <select className="input" value={settings.default_exam_violation_action || 'terminate'} onChange={(e) => setSettings({ ...settings, default_exam_violation_action: e.target.value })}>
                  <option value="terminate">Terminate</option>
                  <option value="auto_submit">Auto Submit</option>
                </select>
              </div>
            </div>
            <div className="pt-3 border-t border-slate-100">
              <label className="label text-orange-600">Employee Dashboard Visibility (Select sections to show)</label>
              <div className="grid grid-cols-2 gap-2.5 mt-2 p-3 rounded-xl bg-orange-50/50 border border-orange-100">
                {[
                  { key: 'dashboard', label: 'Dashboard Overview' },
                  { key: 'attendance', label: 'My Attendance (GPS)' },
                  { key: 'tasks', label: 'My Tasks' },
                  { key: 'work_monitoring', label: 'Work Monitoring' },
                  { key: 'tests', label: 'My Tests & Results' },
                  { key: 'profile', label: 'My Profile & Password' },
                ].map((m) => (
                  <label key={m.key} className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded accent-orange-500"
                      checked={Boolean(empModules[m.key])}
                      onChange={(e) => setEmpModules({ ...empModules, [m.key]: e.target.checked })}
                    />
                    <span>{m.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <button type="submit" className="btn-primary"><Save className="w-4 h-4" /> Save Settings</button>
          </form>
        </div>

        <div className="card p-6 h-fit">
          <div className="flex items-center gap-2 mb-4">
            <Lock className="w-5 h-5 text-indigo-600" />
            <h2 className="font-bold text-slate-900">Admin Password Management</h2>
          </div>
          <form onSubmit={changePassword} className="space-y-3">
            <div>
              <label className="label">Current Password</label>
              <PasswordInput value={pwForm.currentPassword} onChange={(val) => setPwForm({ ...pwForm, currentPassword: val })} placeholder="Enter current password" required />
            </div>
            <div>
              <label className="label">New Password (min 6 chars)</label>
              <PasswordInput value={pwForm.newPassword} onChange={(val) => setPwForm({ ...pwForm, newPassword: val })} placeholder="Enter new password" required minLength={6} />
            </div>
            <button type="submit" className="btn-primary">Update Admin Password</button>
          </form>
        </div>
      </div>

      <div className="card p-5">
        <div className="flex items-center gap-2 mb-3">
          <ShieldAlert className="w-5 h-5 text-slate-600" />
          <h2 className="font-bold text-slate-900">Recent Admin & Security Audit Logs</h2>
        </div>
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left uppercase text-slate-500">
              <tr>
                <th className="p-2.5">Timestamp</th>
                <th className="p-2.5">Actor</th>
                <th className="p-2.5">Action</th>
                <th className="p-2.5">Entity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((l) => (
                <tr key={l.id}>
                  <td className="p-2.5 text-slate-500">{new Date(l.created_at).toLocaleString()}</td>
                  <td className="p-2.5 font-medium">{l.actor_type} #{l.actor_id}</td>
                  <td className="p-2.5 font-mono text-indigo-700">{l.action}</td>
                  <td className="p-2.5">{l.entity_type} {l.entity_id ? `#${l.entity_id}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
};
