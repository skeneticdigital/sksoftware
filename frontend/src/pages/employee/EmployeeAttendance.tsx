import React, { useEffect, useState } from 'react';
import { MapPin, LogIn, LogOut, AlertCircle, CheckCircle2 } from 'lucide-react';
import api from '../../api/client';
import { EmployeeShell } from './EmployeeShell';
import { StatusBadge } from '../../components/StatusBadge';

export const EmployeeAttendance: React.FC = () => {
  const [todayData, setTodayData] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loadingAction, setLoadingAction] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [corrForm, setCorrForm] = useState({ attendance_date: new Date().toISOString().slice(0, 10), reason: '' });
  const [liveGps, setLiveGps] = useState<{ lat: number; lng: number; accuracy: number; distance: number | null; error?: string } | null>(null);

  const calcDist = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371000;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  };

  const detectLiveGps = (officesList?: any[]) => {
    if (!navigator.geolocation) {
      setLiveGps({ lat: 0, lng: 0, accuracy: 0, distance: null, error: 'GPS not supported in this browser' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const office = (officesList || todayData?.offices || [])[0];
        const dist = office
          ? calcDist(pos.coords.latitude, pos.coords.longitude, Number(office.latitude), Number(office.longitude))
          : null;
        setLiveGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
          distance: dist,
        });
      },
      (err) => {
        setLiveGps({ lat: 0, lng: 0, accuracy: 0, distance: null, error: err.message || 'GPS permission denied' });
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const loadAll = async () => {
    const [tRes, hRes] = await Promise.all([
      api.get('/attendance/my-today'),
      api.get('/attendance/my-history'),
    ]);
    setTodayData(tRes.data);
    setHistory(hRes.data.records || []);
    detectLiveGps(tRes.data.offices);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const getPosition = (): Promise<{ latitude: number; longitude: number; accuracy: number }> =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by your browser.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          }),
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            reject(new Error('Location permission was denied. Please allow GPS access to mark attendance.'));
          } else {
            reject(new Error('Unable to capture GPS location. Please ensure location services are enabled.'));
          }
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });

  const handleCheckIn = async () => {
    setFeedback(null);
    setLoadingAction(true);
    try {
      let coords: any = {};
      if (todayData?.settings?.require_gps) {
        coords = await getPosition();
      }
      const { data } = await api.post('/attendance/check-in', coords);
      setFeedback({ type: 'success', text: `${data.message}. ${data.location?.reason || ''}` });
      loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.response?.data?.error || err.message || 'Check-in failed' });
    } finally {
      setLoadingAction(false);
    }
  };

  const handleCheckOut = async () => {
    setFeedback(null);
    setLoadingAction(true);
    try {
      let coords: any = {};
      try {
        coords = await getPosition();
      } catch {
        // optional on check-out
      }
      const { data } = await api.post('/attendance/check-out', coords);
      setFeedback({ type: 'success', text: data.message });
      loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.response?.data?.error || 'Check-out failed' });
    } finally {
      setLoadingAction(false);
    }
  };

  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/attendance/corrections', corrForm);
    setFeedback({ type: 'success', text: 'Attendance correction request submitted to Admin.' });
    setCorrForm({ ...corrForm, reason: '' });
  };

  const rec = todayData?.record;
  const settings = todayData?.settings;

  return (
    <EmployeeShell title="My Attendance (GPS Verified)">
      {feedback && (
        <div className={`mb-5 p-4 rounded-xl border flex items-start gap-3 text-sm ${
          feedback.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertCircle className="w-5 h-5 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="card p-6 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-bold text-lg text-slate-900">Daily Check-In & Check-Out</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Allowed Window: <strong>{settings?.first_checkin_time?.slice(0, 5)} – {settings?.last_checkin_time?.slice(0, 5)}</strong> (Server Time)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm">
                🔥 {todayData?.streak?.currentStreak ?? 0} Day Streak
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                <MapPin className="w-3.5 h-3.5" /> GPS Geofence {settings?.require_gps ? 'Active' : 'Optional'}
              </span>
            </div>
          </div>

          {/* Live GPS Connection Status */}
          <div className="mb-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <MapPin className={`w-4 h-4 ${liveGps?.error ? 'text-rose-500' : 'text-emerald-600'}`} />
              {liveGps?.error ? (
                <span className="text-rose-600 font-medium">GPS Error: {liveGps.error}</span>
              ) : liveGps ? (
                <span className="text-slate-700">
                  <strong>GPS Connected</strong> ({liveGps.lat.toFixed(5)}, {liveGps.lng.toFixed(5)}) ·{' '}
                  {liveGps.distance !== null && todayData?.offices?.[0] ? (
                    liveGps.distance <= Number(todayData.offices[0].radius_meters || 150) ? (
                      <span className="text-emerald-700 font-semibold">
                        Inside {todayData.offices[0].name} ({liveGps.distance}m away)
                      </span>
                    ) : (
                      <span className="text-rose-600 font-semibold">
                        {liveGps.distance >= 1000 ? `${(liveGps.distance / 1000).toFixed(1)} km` : `${liveGps.distance}m`} from {todayData.offices[0].name} (Allowed: {todayData.offices[0].radius_meters}m)
                      </span>
                    )
                  ) : null}
                </span>
              ) : (
                <span className="text-slate-500">Detecting live GPS location...</span>
              )}
            </div>
            <button type="button" onClick={() => detectLiveGps()} className="text-indigo-600 font-semibold hover:underline">
              Refresh GPS
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-5">
            <button
              onClick={handleCheckIn}
              disabled={loadingAction || Boolean(rec?.check_in_time)}
              className="btn-primary py-4 text-base bg-emerald-600 hover:bg-emerald-700"
            >
              <LogIn className="w-5 h-5" />
              {rec?.check_in_time ? 'Checked In' : loadingAction ? 'Verifying GPS...' : 'Check In Now'}
            </button>
            <button
              onClick={handleCheckOut}
              disabled={loadingAction || !rec?.check_in_time || Boolean(rec?.check_out_time)}
              className="btn-primary py-4 text-base bg-indigo-600 hover:bg-indigo-700"
            >
              <LogOut className="w-5 h-5" />
              {rec?.check_out_time ? 'Checked Out' : 'Check Out Now'}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl text-center text-xs">
            <div>
              <div className="text-slate-500">Check-In</div>
              <div className="font-bold text-slate-900 text-sm mt-1">
                {rec?.check_in_time ? new Date(rec.check_in_time).toLocaleTimeString() : '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Check-Out</div>
              <div className="font-bold text-slate-900 text-sm mt-1">
                {rec?.check_out_time ? new Date(rec.check_out_time).toLocaleTimeString() : '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Working Hours</div>
              <div className="font-bold text-slate-900 text-sm mt-1">
                {rec ? `${(Number(rec.working_minutes || 0) / 60).toFixed(2)}h` : '0.00h'}
              </div>
            </div>
          </div>
        </div>

        <div className="card p-6">
          <h3 className="font-bold text-slate-900 mb-3">Request Attendance Correction</h3>
          <form onSubmit={submitCorrection} className="space-y-3">
            <div>
              <label className="label">Date</label>
              <input type="date" className="input" value={corrForm.attendance_date} onChange={(e) => setCorrForm({ ...corrForm, attendance_date: e.target.value })} required />
            </div>
            <div>
              <label className="label">Reason</label>
              <textarea className="input" rows={3} placeholder="Explain why a correction is needed..." value={corrForm.reason} onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })} required />
            </div>
            <button type="submit" className="btn-secondary w-full">Submit Request</button>
          </form>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 font-semibold text-sm">My Attendance History</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Check-In</th>
                <th className="px-4 py-3">Check-Out</th>
                <th className="px-4 py-3">Working Hrs</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-400">No attendance history yet.</td></tr>
              ) : (
                history.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium">{r.attendance_date}</td>
                    <td className="px-4 py-3">{r.check_in_time ? new Date(r.check_in_time).toLocaleTimeString() : '—'}</td>
                    <td className="px-4 py-3">{r.check_out_time ? new Date(r.check_out_time).toLocaleTimeString() : '—'}</td>
                    <td className="px-4 py-3">{(Number(r.working_minutes || 0) / 60).toFixed(2)}h</td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge value={r.location_status} /></td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge value={r.attendance_status} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </EmployeeShell>
  );
};
