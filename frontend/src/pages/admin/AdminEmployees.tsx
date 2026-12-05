import React, { useEffect, useState } from 'react';
import { Plus, Upload, Search, Eye, Trash2, Edit2, X } from 'lucide-react';
import api from '../../api/client';
import { AdminShell } from './AdminShell';
import { PasswordInput } from '../../components/PasswordInput';
import { DateDropdown } from '../../components/DateTimeDropdowns';

export const AdminEmployees: React.FC = () => {
  const [employees, setEmployees] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [total, setTotal] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [profileData, setProfileData] = useState<any>(null);
  const [msg, setMsg] = useState('');

  const [form, setForm] = useState({
    employee_code: '',
    name: '',
    email: '',
    password: '',
    department_id: '',
    designation: '',
    joining_date: new Date().toISOString().slice(0, 10),
    contact_number: '',
    status: 'active',
  });
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  const loadData = async () => {
    const [empRes, deptRes] = await Promise.all([
      api.get('/employees', { params: { search, department_id: deptFilter || undefined, limit: 150 } }),
      api.get('/employees/departments'),
    ]);
    setEmployees(empRes.data.employees || []);
    setTotal(empRes.data.total || 0);
    setDepartments(deptRes.data.departments || []);
  };

  useEffect(() => {
    loadData();
  }, [search, deptFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      employee_code: `USER${String(total + 1).padStart(3, '0')}`,
      name: '',
      email: '',
      password: '',
      department_id: departments[0]?.id ? String(departments[0].id) : '',
      designation: '',
      joining_date: new Date().toISOString().slice(0, 10),
      contact_number: '',
      status: 'active',
    });
    setPhotoFile(null);
    setShowModal(true);
  };

  const openEdit = (emp: any) => {
    setEditing(emp);
    setForm({
      employee_code: emp.employee_code,
      name: emp.name,
      email: emp.email,
      password: '',
      department_id: emp.department_id ? String(emp.department_id) : '',
      designation: emp.designation,
      joining_date: emp.joining_date?.slice(0, 10) || '',
      contact_number: emp.contact_number || '',
      status: emp.status,
    });
    setPhotoFile(null);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => {
      if (v !== '') fd.append(k, v);
    });
    if (photoFile) fd.append('profile_photo', photoFile);

    try {
      if (editing) {
        await api.put(`/employees/${editing.id}`, fd);
        setMsg('Employee updated successfully.');
      } else {
        await api.post('/employees', fd);
        setMsg('Employee created successfully.');
      }
      setShowModal(false);
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to save employee');
    }
  };

  const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const { data } = await api.post('/employees/bulk-upload', fd);
      setMsg(data.message);
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Bulk upload failed');
    }
    e.target.value = '';
  };

  const handleToggleStatus = async (emp: any) => {
    const nextStatus = emp.status === 'active' ? 'inactive' : 'active';
    setEmployees((prev) => prev.map((e) => (e.id === emp.id ? { ...e, status: nextStatus } : e)));
    try {
      const fd = new FormData();
      fd.append('status', nextStatus);
      await api.put(`/employees/${emp.id}`, fd);
    } catch {
      loadData();
    }
  };

  const handleDeletePermanent = async (id: number) => {
    if (!confirm('Permanently delete this user? This action cannot be undone.')) return;
    await api.delete(`/employees/${id}?permanent=true`);
    loadData();
  };

  const viewProfile = async (id: number) => {
    const { data } = await api.get(`/employees/${id}`);
    setProfileData(data);
  };

  return (
    <AdminShell title="User Management">
      {msg && (
        <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="card p-4 mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex items-center flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-orange-500 absolute left-3 pointer-events-none" />
            <input
              className="input pl-10"
              placeholder="Search by name, ID, email, designation..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="btn-secondary cursor-pointer">
            <Upload className="w-4 h-4" /> Bulk Excel/CSV
            <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleBulkUpload} />
          </label>
          <button onClick={openCreate} className="btn-primary">
            <Plus className="w-4 h-4" /> Add User
          </button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 text-xs text-slate-500 font-medium">
          Showing {employees.length} of {total} users
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 uppercase">
              <tr className="bg-gradient-to-r from-indigo-50/70 to-orange-50/50">
                <th className="px-4 py-3 whitespace-nowrap">User ID</th>
                <th className="px-4 py-3 whitespace-nowrap">Name & Email</th>
                <th className="px-4 py-3 whitespace-nowrap">Designation</th>
                <th className="px-4 py-3 whitespace-nowrap">Joined</th>
                <th className="px-4 py-3 whitespace-nowrap">Status</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 whitespace-nowrap font-mono text-xs font-semibold text-indigo-700">{emp.employee_code}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{emp.name}</div>
                    <div className="text-xs text-slate-500">{emp.email}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{emp.designation}</td>
                  <td className="px-4 py-3 text-slate-500 text-xs">{emp.joining_date?.slice(0, 10)}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(emp)}
                      title="Click to toggle Active / Inactive"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                        emp.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${emp.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                      {emp.status === 'active' ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button onClick={() => viewProfile(emp.id)} className="p-1.5 rounded hover:bg-slate-100 text-slate-600" title="View Profile">
                        <Eye className="w-4 h-4" />
                      </button>
                      <button onClick={() => openEdit(emp)} className="p-1.5 rounded hover:bg-slate-100 text-indigo-600" title="Edit User">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDeletePermanent(emp.id)} className="p-1.5 rounded hover:bg-rose-50 text-rose-600" title="Delete User Permanently">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Employee Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">{editing ? 'Edit User' : 'Add New User'}</h2>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">User ID</label>
                  <input className="input" value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} required />
                </div>
                <div>
                  <label className="label">Full Name</label>
                  <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Email Address</label>
                  <input type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                </div>
                <div>
                  <label className="label">{editing ? 'Reset Password (optional)' : 'Set Password'}</label>
                  <PasswordInput
                    value={form.password}
                    onChange={(val) => setForm({ ...form, password: val })}
                    placeholder={editing ? 'Leave blank to keep current' : 'Enter password (min 6 chars)'}
                    required={!editing}
                    minLength={editing ? undefined : 6}
                  />
                </div>
              </div>
              <div>
                <label className="label">Designation</label>
                <input className="input" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Joining Date</label>
                  <DateDropdown
                    value={form.joining_date}
                    onChange={(val) => setForm({ ...form, joining_date: val })}
                  />
                </div>
                <div>
                  <label className="label">Contact Number</label>
                  <input className="input" value={form.contact_number} onChange={(e) => setForm({ ...form, contact_number: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">Profile Photo</label>
                <input type="file" accept="image/*" className="input" onChange={(e) => setPhotoFile(e.target.files?.[0] || null)} />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Save User</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Employee Profile Modal */}
      {profileData && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-lg font-bold">{profileData.employee.name}</h2>
                <p className="text-xs text-slate-500">{profileData.employee.employee_code} · {profileData.employee.designation} · {profileData.employee.department_name}</p>
              </div>
              <button onClick={() => setProfileData(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-3 gap-3 mb-4 text-center">
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="text-xl font-bold">{profileData.attendance.length}</div>
                <div className="text-xs text-slate-500">Attendance Logs</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="text-xl font-bold">{profileData.tasks.length}</div>
                <div className="text-xs text-slate-500">Assigned Tasks</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="text-xl font-bold">{profileData.testAttempts.length}</div>
                <div className="text-xs text-slate-500">Test Attempts</div>
              </div>
            </div>
            <h3 className="font-semibold text-sm mb-2">Recent Attendance</h3>
            <div className="text-xs space-y-1 mb-4">
              {profileData.attendance.slice(0, 5).map((a: any) => (
                <div key={a.id} className="flex justify-between py-1 border-b border-slate-100">
                  <span>{a.attendance_date}</span>
                  <span>{a.attendance_status} ({a.location_status})</span>
                </div>
              ))}
              {profileData.attendance.length === 0 && <div className="text-slate-400">No attendance records.</div>}
            </div>
            <h3 className="font-semibold text-sm mb-2">Test Results</h3>
            <div className="text-xs space-y-1">
              {profileData.testAttempts.map((t: any) => (
                <div key={t.id} className="flex justify-between py-1 border-b border-slate-100">
                  <span>{t.test_name}</span>
                  <span className="font-medium">{t.total_marks_obtained}/{t.total_marks} ({t.status})</span>
                </div>
              ))}
              {profileData.testAttempts.length === 0 && <div className="text-slate-400">No test attempts.</div>}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
};
