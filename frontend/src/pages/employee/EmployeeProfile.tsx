import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { EmployeeShell } from './EmployeeShell';
import { PasswordInput } from '../../components/PasswordInput';

export const EmployeeProfile: React.FC = () => {
  const { user } = useAuth();
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [msg, setMsg] = useState('');

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    try {
      await api.post('/auth/employee/change-password', pwForm);
      setMsg('Password updated successfully.');
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to update password');
    }
  };

  return (
    <EmployeeShell title="My Profile & Security">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-6">
          <h2 className="font-bold text-slate-900 mb-4">Employee Information</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b"><span className="text-slate-500">Employee ID</span><span className="font-mono font-semibold">{user?.employee_code}</span></div>
            <div className="flex justify-between py-2 border-b"><span className="text-slate-500">Full Name</span><span className="font-medium">{user?.name}</span></div>
            <div className="flex justify-between py-2 border-b"><span className="text-slate-500">Email</span><span>{user?.email}</span></div>
            <div className="flex justify-between py-2 border-b"><span className="text-slate-500">Designation</span><span>{user?.designation || '-'}</span></div>
            <div className="flex justify-between py-2"><span className="text-slate-500">Joining Date</span><span>{user?.joining_date?.slice(0, 10) || '-'}</span></div>
          </div>
        </div>

        <div className="card p-6 h-fit">
          <div className="flex items-center gap-2 mb-4">
            <Lock className="w-5 h-5 text-indigo-600" />
            <h2 className="font-bold text-slate-900">Change Password</h2>
          </div>
          {msg && <div className="mb-3 p-3 rounded-lg bg-emerald-50 text-emerald-700 text-sm">{msg}</div>}
          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <label className="label">Current Password</label>
              <PasswordInput value={pwForm.currentPassword} onChange={(val) => setPwForm({ ...pwForm, currentPassword: val })} placeholder="Enter current password" required />
            </div>
            <div>
              <label className="label">New Password (min 6 chars)</label>
              <PasswordInput value={pwForm.newPassword} onChange={(val) => setPwForm({ ...pwForm, newPassword: val })} placeholder="Enter new password" required minLength={6} />
            </div>
            <button type="submit" className="btn-primary">Update Password</button>
          </form>
        </div>
      </div>
    </EmployeeShell>
  );
};
