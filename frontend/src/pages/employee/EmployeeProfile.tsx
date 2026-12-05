import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { EmployeeShell } from './EmployeeShell';

export const EmployeeProfile: React.FC = () => {
  const { user } = useAuth();

  return (
    <EmployeeShell title="My Profile">
      <div className="max-w-xl">
        <div className="card p-6 border-t-4 border-t-indigo-500">
          <h2 className="font-bold text-slate-900 mb-4">User Information</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">User ID</span>
              <span className="font-mono font-semibold text-indigo-700">{user?.employee_code}</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Full Name</span>
              <span className="font-medium text-slate-900">{user?.name}</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Email</span>
              <span>{user?.email}</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-slate-500">Designation</span>
              <span>{user?.designation || '-'}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-500">Joining Date</span>
              <span>{user?.joining_date?.slice(0, 10) || '-'}</span>
            </div>
          </div>
        </div>
      </div>
    </EmployeeShell>
  );
};
