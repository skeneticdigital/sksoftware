import React, { useEffect, useState } from 'react';
import { MapPin, Clock, Download, Check, X, Plus } from 'lucide-react';
import api, { API_BASE, getActiveToken } from '../../api/client';
import { AdminShell } from './AdminShell';
import { DateDropdown, TimeDropdown } from '../../components/DateTimeDropdowns';

export const AdminAttendance: React.FC = () => {
  const [tab, setTab] = useState<'records' | 'timings' | 'geofence' | 'corrections'>('records');
  const [summary, setSummary] = useState<any>({});
  const [records, setRecords] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [settingsList, setSettingsList] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [corrections, setCorrections] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const [filters, setFilters] = useState({
    date: new Date().toISOString().slice(0, 10),
    department_id: '',
    employee_id: '',
  });

  const [timingForm, setTimingForm] = useState({
    scope_type: 'global',
    department_id: '',
    employee_id: '',
    first_checkin_time: '10:00',
    last_checkin_time: '10:05',
    grace_period_minutes: 0,
    late_rule: 'mark_late',
    office_start_time: '10:00',
    office_end_time: '18:00',
    full_day_hours: 8,
    half_day_hours: 4,
    overtime_after_hours: 8.5,
    break_duration_minutes: 60,
    weekly_working_days: 'Mon,Tue,Wed,Thu,Fri',
    require_gps: true,
    max_gps_accuracy_meters: 150,
  });

  const [officeForm, setOfficeForm] = useState({
    id: null as number | null,
    name: '',
    address: '',
    latitude: '',
    longitude: '',
    radius_meters: 100,
    is_primary: true,
  });

  const loadAll = async () => {
    const [sumRes, recRes, deptRes, empRes, setRes, offRes, corrRes] = await Promise.all([
      api.get('/attendance/admin/summary', { params: { date: filters.date } }),
      api.get('/attendance/admin/records', { params: {
        date: filters.date || undefined,
        department_id: filters.department_id || undefined,
        employee_id: filters.employee_id || undefined,
      }}),
      api.get('/employees/departments'),
      api.get('/employees', { params: { limit: 200 } }),
      api.get('/attendance/admin/settings'),
      api.get('/attendance/admin/offices'),
      api.get('/attendance/admin/corrections'),
    ]);
    setSummary(sumRes.data);
    setRecords(recRes.data.records || []);
    setDepartments(deptRes.data.departments || []);
    setEmployees(empRes.data.employees || []);
    setSettingsList(setRes.data.settings || []);
    setOffices(offRes.data.offices || []);
    setCorrections(corrRes.data.requests || []);

    const globalSet = (setRes.data.settings || []).find((s: any) => s.scope_type === 'global');
    if (globalSet) {
      setTimingForm((prev) => ({
        ...prev,
        first_checkin_time: globalSet.first_checkin_time.slice(0, 5),
        last_checkin_time: globalSet.last_checkin_time.slice(0, 5),
        grace_period_minutes: globalSet.grace_period_minutes,
        late_rule: globalSet.late_rule,
        office_start_time: globalSet.office_start_time.slice(0, 5),
        office_end_time: globalSet.office_end_time.slice(0, 5),
        full_day_hours: globalSet.full_day_hours,
        half_day_hours: globalSet.half_day_hours,
        overtime_after_hours: globalSet.overtime_after_hours,
        break_duration_minutes: globalSet.break_duration_minutes,
        weekly_working_days: globalSet.weekly_working_days,
        require_gps: Boolean(globalSet.require_gps),
        max_gps_accuracy_meters: globalSet.max_gps_accuracy_meters,
      }));
    }
    const primaryOffice = (offRes.data.offices || [])[0];
    if (primaryOffice && !officeForm.id) {
      setOfficeForm({
        id: primaryOffice.id,
        name: primaryOffice.name,
        address: primaryOffice.address,
        latitude: String(primaryOffice.latitude),
        longitude: String(primaryOffice.longitude),
        radius_meters: primaryOffice.radius_meters,
        is_primary: Boolean(primaryOffice.is_primary),
      });
    }
  };

  useEffect(() => {
    loadAll();
  }, [filters.date, filters.department_id, filters.employee_id]);

  const saveTimings = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/attendance/admin/settings', timingForm);
    setMsg('Attendance timing configuration saved.');
    loadAll();
  };

  const saveOffice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (officeForm.id) {
      await api.put(`/attendance/admin/offices/${officeForm.id}`, officeForm);
    } else {
      await api.post('/attendance/admin/offices', officeForm);
    }
    setMsg('Office GPS geofence saved.');
    loadAll();
  };

  const reviewCorrection = async (id: number, status: 'approved' | 'rejected') => {
    await api.put(`/attendance/admin/corrections/${id}`, { status });
    setMsg(`Correction request ${status}.`);
    loadAll();
  };

  const downloadExport = (fmt: 'excel' | 'pdf') => {
    const token = getActiveToken();
    const qs = new URLSearchParams({ type: 'daily', from: filters.date, to: filters.date }).toString();
    fetch(`${API_BASE}/api/reports/export/${fmt}?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `attendance-${filters.date}.${fmt === 'excel' ? 'xlsx' : 'pdf'}`;
        a.click();
      });
  };

  return (
    <AdminShell title="Attendance & GPS Geofencing">
      {msg && (
        <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total Users', value: summary.totalEmployees ?? 0, accent: 'border-t-4 border-t-indigo-500 bg-indigo-50/30', text: 'text-indigo-700' },
          { label: 'Present Today', value: summary.presentToday ?? 0, accent: 'border-t-4 border-t-emerald-500 bg-emerald-50/30', text: 'text-emerald-700' },
          { label: 'Absent Today', value: summary.absentToday ?? 0, accent: 'border-t-4 border-t-rose-500 bg-rose-50/30', text: 'text-rose-700' },
          { label: 'Late Arrivals', value: summary.lateArrivals ?? 0, accent: 'border-t-4 border-t-orange-500 bg-orange-50/30', text: 'text-orange-700' },
          { label: 'Inside Office Now', value: summary.currentlyInside ?? 0, accent: 'border-t-4 border-t-sky-500 bg-sky-50/30', text: 'text-sky-700' },
          { label: 'Checked Out', value: summary.checkedOut ?? 0, accent: 'border-t-4 border-t-violet-500 bg-violet-50/30', text: 'text-violet-700' },
          { label: 'On Leave', value: summary.onLeave ?? 0, accent: 'border-t-4 border-t-amber-500 bg-amber-50/30', text: 'text-amber-700' },
          { label: 'Monthly Attendance %', value: `${summary.monthlyAttendancePercentage ?? 0}%`, accent: 'border-t-4 border-t-teal-500 bg-teal-50/30', text: 'text-teal-700' },
        ].map((item) => (
          <div key={item.label} className={`card p-4 ${item.accent}`}>
            <div className="text-xs font-medium text-slate-500">{item.label}</div>
            <div className={`text-2xl font-bold mt-1 ${item.text}`}>{item.value}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-5">
        {[
          { id: 'records', label: 'Attendance Records' },
          { id: 'timings', label: 'Timing & Rules Config' },
          { id: 'geofence', label: 'Office GPS Geofencing' },
          { id: 'corrections', label: `Correction Requests (${corrections.filter((c) => c.status === 'pending').length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
              tab === t.id ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'records' && (
        <div className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-52">
                <DateDropdown value={filters.date} onChange={(val) => setFilters({ ...filters, date: val })} />
              </div>
              <select className="input w-56" value={filters.employee_id} onChange={(e) => setFilters({ ...filters, employee_id: e.target.value })}>
                <option value="">All Users</option>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_code} - {e.name}</option>)}
              </select>
            </div>
            <div className="flex gap-2">
              <button onClick={() => downloadExport('excel')} className="btn-secondary"><Download className="w-4 h-4" /> Excel</button>
              <button onClick={() => downloadExport('pdf')} className="btn-secondary"><Download className="w-4 h-4" /> PDF</button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gradient-to-r from-indigo-50/70 to-orange-50/50 text-left text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">User ID</th>
                  <th className="px-4 py-3 whitespace-nowrap">User Name</th>
                  <th className="px-4 py-3 whitespace-nowrap">Check-In</th>
                  <th className="px-4 py-3 whitespace-nowrap">Check-Out</th>
                  <th className="px-4 py-3 whitespace-nowrap">Working Hrs</th>
                  <th className="px-4 py-3 whitespace-nowrap">Location Status</th>
                  <th className="px-4 py-3 whitespace-nowrap">Attendance Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.length === 0 ? (
                  <tr><td colSpan={7} className="py-8 text-center text-slate-400">No attendance records for selected filter.</td></tr>
                ) : (
                  records.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-xs font-semibold text-indigo-700">{r.employee_code}</td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-900">{r.employee_name}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">{r.check_in_time ? new Date(r.check_in_time).toLocaleTimeString() : '-'}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">{r.check_out_time ? new Date(r.check_out_time).toLocaleTimeString() : '-'}</td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium">{(Number(r.working_minutes || 0) / 60).toFixed(2)}h</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700">{r.location_status}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                          r.attendance_status === 'present' ? 'bg-emerald-50 text-emerald-700' :
                          r.attendance_status === 'late' ? 'bg-orange-50 text-orange-700' : 'bg-rose-50 text-rose-700'
                        }`}>
                          {r.attendance_status.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'timings' && (
        <div className="card p-6 max-w-3xl">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-indigo-600" />
            <h2 className="font-bold text-slate-900">Attendance Time Window & Rules (Server-Time Enforced)</h2>
          </div>
          <form onSubmit={saveTimings} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label">Rule Scope</label>
                <select className="input" value={timingForm.scope_type} onChange={(e) => setTimingForm({ ...timingForm, scope_type: e.target.value })}>
                  <option value="global">Company Global Default</option>
                  <option value="employee">Specific User</option>
                </select>
              </div>
              {timingForm.scope_type === 'department' && (
                <div>
                  <label className="label">Department</label>
                  <select className="input" value={timingForm.department_id} onChange={(e) => setTimingForm({ ...timingForm, department_id: e.target.value })} required>
                    <option value="">Select Department</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
              )}
              {timingForm.scope_type === 'employee' && (
                <div>
                  <label className="label">Employee</label>
                  <select className="input" value={timingForm.employee_id} onChange={(e) => setTimingForm({ ...timingForm, employee_id: e.target.value })} required>
                    <option value="">Select Employee</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_code} - {e.name}</option>)}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label">First Allowed Check-In</label>
                <TimeDropdown value={timingForm.first_checkin_time} onChange={(val) => setTimingForm({ ...timingForm, first_checkin_time: val })} />
              </div>
              <div>
                <label className="label">Last Allowed Check-In</label>
                <TimeDropdown value={timingForm.last_checkin_time} onChange={(val) => setTimingForm({ ...timingForm, last_checkin_time: val })} />
              </div>
              <div>
                <label className="label">Grace Period (mins)</label>
                <input type="number" className="input" value={timingForm.grace_period_minutes} onChange={(e) => setTimingForm({ ...timingForm, grace_period_minutes: Number(e.target.value) })} />
              </div>
              <div>
                <label className="label">Late Arrival Rule</label>
                <select className="input" value={timingForm.late_rule} onChange={(e) => setTimingForm({ ...timingForm, late_rule: e.target.value })}>
                  <option value="mark_late">Mark as Late</option>
                  <option value="block_checkin">Block Check-In (Window Closed)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label">Office Start Time</label>
                <TimeDropdown value={timingForm.office_start_time} onChange={(val) => setTimingForm({ ...timingForm, office_start_time: val })} />
              </div>
              <div>
                <label className="label">Office End Time</label>
                <TimeDropdown value={timingForm.office_end_time} onChange={(val) => setTimingForm({ ...timingForm, office_end_time: val })} />
              </div>
              <div>
                <label className="label">Full-Day Hours</label>
                <input type="number" step="0.5" className="input" value={timingForm.full_day_hours} onChange={(e) => setTimingForm({ ...timingForm, full_day_hours: Number(e.target.value) })} />
              </div>
              <div>
                <label className="label">Half-Day Hours</label>
                <input type="number" step="0.5" className="input" value={timingForm.half_day_hours} onChange={(e) => setTimingForm({ ...timingForm, half_day_hours: Number(e.target.value) })} />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label">Weekly Working Days</label>
                <input className="input" value={timingForm.weekly_working_days} onChange={(e) => setTimingForm({ ...timingForm, weekly_working_days: e.target.value })} />
              </div>
              <div>
                <label className="label">Overtime After (hrs)</label>
                <input type="number" step="0.5" className="input" value={timingForm.overtime_after_hours} onChange={(e) => setTimingForm({ ...timingForm, overtime_after_hours: Number(e.target.value) })} />
              </div>
              <div className="flex items-center gap-2 pt-5">
                <input type="checkbox" id="reqGps" checked={timingForm.require_gps} onChange={(e) => setTimingForm({ ...timingForm, require_gps: e.target.checked })} />
                <label htmlFor="reqGps" className="text-sm font-medium text-slate-700">Require GPS Geofencing</label>
              </div>
            </div>

            <button type="submit" className="btn-primary">Save Attendance Timing Rules</button>
          </form>

          {settingsList.length > 0 && (
            <div className="mt-6 pt-5 border-t border-slate-100">
              <h3 className="text-sm font-semibold mb-2">Active Configured Rules</h3>
              <div className="space-y-2 text-xs">
                {settingsList.map((s) => (
                  <div key={s.id} className="p-3 bg-slate-50 rounded-lg flex justify-between">
                    <span className="font-semibold uppercase">{s.scope_type} {s.department_name || s.employee_name || ''}</span>
                    <span>Window: {s.first_checkin_time.slice(0, 5)} – {s.last_checkin_time.slice(0, 5)} | Rule: {s.late_rule}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'geofence' && (
        <div className="card p-6 max-w-2xl">
          <div className="flex items-center gap-2 mb-4">
            <MapPin className="w-5 h-5 text-indigo-600" />
            <h2 className="font-bold text-slate-900">Office Location & GPS Geofence Radius</h2>
          </div>
          <form onSubmit={saveOffice} className="space-y-4">
            <div>
              <label className="label">Company Office Name</label>
              <input className="input" value={officeForm.name} onChange={(e) => setOfficeForm({ ...officeForm, name: e.target.value })} required />
            </div>
            <div>
              <label className="label">Office Address</label>
              <input className="input" value={officeForm.address} onChange={(e) => setOfficeForm({ ...officeForm, address: e.target.value })} required />
            </div>
            <div>
              <label className="label">Paste Google Maps Link or Coordinates (Optional Quick Set)</label>
              <input
                className="input"
                placeholder="Paste Google Maps URL or e.g. 9.5081393, 77.6328181"
                onChange={(e) => {
                  const val = e.target.value;
                  const match = val.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
                  if (match) {
                    setOfficeForm((f) => ({ ...f, latitude: match[1], longitude: match[2] }));
                  }
                }}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="label">GPS Latitude</label>
                <input className="input" value={officeForm.latitude} onChange={(e) => setOfficeForm({ ...officeForm, latitude: e.target.value })} required />
              </div>
              <div>
                <label className="label">GPS Longitude</label>
                <input className="input" value={officeForm.longitude} onChange={(e) => setOfficeForm({ ...officeForm, longitude: e.target.value })} required />
              </div>
              <div>
                <label className="label">Allowed Radius (meters)</label>
                <input type="number" className="input" value={officeForm.radius_meters} onChange={(e) => setOfficeForm({ ...officeForm, radius_meters: Number(e.target.value) })} required />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn-primary">Save Office Geofence</button>
              <button
                type="button"
                className="btn-secondary border-orange-300 text-orange-700 hover:bg-orange-50"
                onClick={() => {
                  if (!navigator.geolocation) {
                    alert('Geolocation is not supported by your browser.');
                    return;
                  }
                  navigator.geolocation.getCurrentPosition(
                    (pos) => {
                      setOfficeForm((f) => ({
                        ...f,
                        latitude: pos.coords.latitude.toFixed(7),
                        longitude: pos.coords.longitude.toFixed(7),
                      }));
                      setMsg(`GPS captured (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}). Click "Save Office Geofence" to apply!`);
                    },
                    (err) => alert(err.message || 'Could not capture GPS. Please allow location permission.'),
                    { enableHighAccuracy: true, timeout: 15000 }
                  );
                }}
              >
                <MapPin className="w-4 h-4" /> Capture My Current Office GPS
              </button>
            </div>
          </form>

          {officeForm.latitude && officeForm.longitude && (
            <div className="mt-5 pt-5 border-t border-slate-100">
              <div className="text-xs font-semibold uppercase text-slate-500 mb-2">
                Live Office Pin Preview ({officeForm.latitude}, {officeForm.longitude} · Radius: {officeForm.radius_meters}m)
              </div>
              <iframe
                title="Office GPS Map"
                className="w-full h-56 rounded-xl border border-slate-200"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${Number(officeForm.longitude) - 0.005},${Number(officeForm.latitude) - 0.005},${Number(officeForm.longitude) + 0.005},${Number(officeForm.latitude) + 0.005}&layer=mapnik&marker=${officeForm.latitude},${officeForm.longitude}`}
              />
            </div>
          )}
        </div>
      )}

      {tab === 'corrections' && (
        <div className="card p-5">
          <h2 className="font-semibold mb-4">Attendance Correction Requests</h2>
          <div className="space-y-3">
            {corrections.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-sm">No correction requests submitted.</div>
            ) : (
              corrections.map((c) => (
                <div key={c.id} className="p-4 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-sm">{c.employee_name} ({c.employee_code}) — {c.attendance_date}</div>
                    <div className="text-xs text-slate-600 mt-1">Reason: {c.reason}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100">{c.status}</span>
                    {c.status === 'pending' && (
                      <>
                        <button onClick={() => reviewCorrection(c.id, 'approved')} className="btn-primary py-1.5 px-3 text-xs"><Check className="w-3.5 h-3.5" /> Approve</button>
                        <button onClick={() => reviewCorrection(c.id, 'rejected')} className="btn-danger py-1.5 px-3 text-xs"><X className="w-3.5 h-3.5" /> Reject</button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
};
