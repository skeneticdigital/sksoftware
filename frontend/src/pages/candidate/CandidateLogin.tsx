import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { GraduationCap, User, ArrowRight, Play, Clock, LogOut, CheckCircle2 } from 'lucide-react';
import { API_BASE } from '../../api/client';
import { PasswordInput } from '../../components/PasswordInput';

const INSTRUCTIONS = [
  'Ensure you have a stable internet connection.',
  'Use a laptop or desktop computer.',
  'Keep your device fully charged.',
  'Login using your assigned username and password.',
  'Do not refresh or close the examination page during the test.',
  'Complete the examination within the allotted time.',
  'Once an answer is submitted, it cannot be changed.',
  'Do not share your examination credentials with anyone.',
];

export const CandidateLogin: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectPath = searchParams.get('redirect');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [portalData, setPortalData] = useState<any>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('sk_candidate_token'));

  const loadPortal = async (tok: string) => {
    try {
      const { data } = await axios.get(`${API_BASE}/api/exams/candidate/portal`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      setPortalData(data);
    } catch {
      localStorage.removeItem('sk_candidate_token');
      setToken(null);
      setPortalData(null);
    }
  };

  useEffect(() => {
    if (token) {
      if (redirectPath) {
        navigate(redirectPath, { replace: true });
      } else {
        loadPortal(token);
      }
    }
  }, [token]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await axios.post(`${API_BASE}/api/exams/candidate/login`, { username, password });
      localStorage.setItem('sk_candidate_token', data.token);
      setToken(data.token);
      if (redirectPath) {
        navigate(redirectPath, { replace: true });
      } else {
        await loadPortal(data.token);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Invalid username or password.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('sk_candidate_token');
    setToken(null);
    setPortalData(null);
  };

  // Logged-in Candidate Portal View
  if (token && portalData) {
    const assignments = portalData.assignments || [];
    const activeExam = assignments.find((a: any) => a.canStart);

    return (
      <div className="min-h-screen bg-slate-50 py-8 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="card p-5 mb-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                <GraduationCap className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-bold text-slate-900">Welcome, {portalData.candidate.name}</h1>
                <p className="text-xs text-slate-500">Username: {portalData.candidate.username}</p>
              </div>
            </div>
            <button onClick={handleLogout} className="btn-secondary text-xs">
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>

          {activeExam ? (
            <div className="card p-6 mb-6 border-2 border-emerald-400 bg-emerald-50/40">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-600 text-white">EXAMINATION OPEN</span>
                  <h2 className="text-xl font-bold text-slate-900 mt-2">{activeExam.name}</h2>
                  <p className="text-xs text-slate-600 mt-1">
                    {activeExam.total_questions} Questions · {activeExam.duration_minutes} Minutes · Passing Marks: {activeExam.passing_marks}
                  </p>
                </div>
                <button
                  onClick={() => navigate(`/exam/${activeExam.access_token}`)}
                  className="btn-primary bg-emerald-600 hover:bg-emerald-700 py-3 px-6 text-base"
                >
                  <Play className="w-5 h-5" /> START TEST
                </button>
              </div>
            </div>
          ) : (
            <div className="card p-6 mb-6 border-l-4 border-l-orange-500 bg-orange-50/40">
              <div className="flex items-start gap-3">
                <Clock className="w-6 h-6 text-orange-600 shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-bold text-slate-900 text-base">
                    Your test will be conducted tomorrow at 11:00 AM. Please log in at the scheduled time.
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    The Start Test button will appear automatically once the Administrator opens the examination at the scheduled time.
                  </p>
                  <button onClick={() => loadPortal(token)} className="mt-3 btn-secondary text-xs py-1.5">
                    Refresh Status
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Completed Results if any */}
          {assignments.some((a: any) => a.session_status && a.session_status !== 'in_progress') && (
            <div className="card p-5 mb-6">
              <h3 className="font-bold text-sm text-slate-900 mb-3">Completed Examinations</h3>
              <div className="space-y-2">
                {assignments
                  .filter((a: any) => a.session_status && a.session_status !== 'in_progress')
                  .map((a: any) => (
                    <div key={a.assignment_id} className="p-3 rounded-lg bg-slate-50 border flex justify-between items-center text-sm">
                      <div>
                        <div className="font-semibold">{a.name}</div>
                        <div className="text-xs text-slate-500">Score: {a.marks_obtained} / {a.total_marks} ({a.percentage}%)</div>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${a.passed ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                        {a.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Examination Instructions */}
          <div className="card p-6">
            <h3 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-indigo-600" /> Examination Instructions
            </h3>
            <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700">
              {INSTRUCTIONS.map((inst, i) => (
                <li key={i}>{inst}</li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    );
  }

  // Login Form
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-orange-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Candidate Examination Portal</h1>
            <p className="text-xs text-slate-500">ITS Online Examination System</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="label">Username</label>
            <div className="relative flex items-center">
              <User className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                className="input pl-10"
                placeholder="Enter your candidate username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label className="label">Password</label>
            <PasswordInput
              value={password}
              onChange={setPassword}
              placeholder="Enter your password"
              required
              showLeftIcon
            />
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
            {loading ? 'Logging in...' : 'Login to Examination Portal'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
