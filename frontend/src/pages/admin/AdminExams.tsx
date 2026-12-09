import React, { useEffect, useState } from 'react';
import {
  Users, BookOpen, CheckCircle2, XCircle, Award, Plus, Upload, Download,
  Play, Square, Copy, Mail, Trash2, Eye, X, Search, Edit2
} from 'lucide-react';
import api, { API_BASE, getActiveToken } from '../../api/client';
import { AdminShell } from './AdminShell';
import { StatusBadge } from '../../components/StatusBadge';
import { DateTimeDropdown } from '../../components/DateTimeDropdowns';
import { PasswordInput } from '../../components/PasswordInput';

function formatIst(raw: any): string {
  if (!raw) return '—';
  const s = String(raw).trim();
  const d = s.includes('T') ? new Date(s) : new Date(s.replace(' ', 'T') + 'Z');
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
}

export const AdminExams: React.FC = () => {
  const [tab, setTab] = useState<'overview' | 'candidates' | 'questions' | 'exams' | 'results'>('overview');
  const [overview, setOverview] = useState<any>({ stats: {}, exams: [] });
  const [candidates, setCandidates] = useState<any[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [exams, setExams] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);

  const [candSearch, setCandSearch] = useState('');
  const [qSearch, setQSearch] = useState('');
  const [qExamFilter, setQExamFilter] = useState('');
  const [resSearch, setResSearch] = useState('');
  const [resFilter, setResFilter] = useState('');
  const [resExamId, setResExamId] = useState('');

  const [showCandModal, setShowCandModal] = useState(false);
  const [showQModal, setShowQModal] = useState(false);
  const [showExamModal, setShowExamModal] = useState(false);
  const [editingExamId, setEditingExamId] = useState<number | null>(null);
  const [createdCreds, setCreatedCreds] = useState<any>(null);
  const [createdExamLink, setCreatedExamLink] = useState<string | null>(null);
  const [bulkErrors, setBulkErrors] = useState<string[]>([]);
  const [viewAnswers, setViewAnswers] = useState<any[] | null>(null);

  const [candForm, setCandForm] = useState({ name: '', email: '', username: '', password: '', examination_id: '' });
  const [qForm, setQForm] = useState({
    examination_id: '',
    question_text: '',
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    correct_option: 'A',
  });
  const [examForm, setExamForm] = useState({
    name: 'Online Assessment — Dec 2026',
    description: '',
    total_questions: '60',
    duration_minutes: '30',
    marks_per_question: 1,
    passing_marks: '30',
    negative_marking_enabled: false,
    negative_marks: 0,
    start_time: '2026-12-10T11:00',
    end_time: '2026-12-10T11:30',
    assign_all_candidates: true,
  });

  const handleTotalQuestionsChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    if (!cleaned) {
      setExamForm((f) => ({ ...f, total_questions: '', duration_minutes: '', passing_marks: '' }));
      return;
    }
    const q = Number(cleaned);
    const autoDuration = Math.max(1, Math.ceil(q / 2));
    const autoPassing = Math.max(1, Math.ceil(q / 2));
    setExamForm((f) => ({
      ...f,
      total_questions: String(q),
      duration_minutes: String(autoDuration),
      passing_marks: String(autoPassing),
    }));
  };

  const loadAll = async () => {
    const [ov, cands, qs, exs, ress] = await Promise.all([
      api.get('/exams/admin/overview'),
      api.get('/exams/admin/candidates', { params: { search: candSearch || undefined } }),
      api.get('/exams/admin/questions', {
        params: {
          search: qSearch || undefined,
          examination_id: qExamFilter || undefined,
        },
      }),
      api.get('/exams/admin/examinations'),
      api.get('/exams/admin/results', {
        params: {
          search: resSearch || undefined,
          filter: resFilter || undefined,
          examination_id: resExamId || undefined,
        },
      }),
    ]);
    setOverview(ov.data);
    setCandidates(cands.data.candidates || []);
    setQuestions(qs.data.questions || []);
    setExams(exs.data.examinations || []);
    setResults(ress.data.results || []);
  };

  useEffect(() => {
    loadAll();
  }, [candSearch, qSearch, qExamFilter, resSearch, resFilter, resExamId]);

  const createCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data } = await api.post('/exams/admin/candidates', candForm);
    setCreatedCreds(data.candidate);
    setShowCandModal(false);
    setCandForm({ name: '', email: '', username: '', password: '', examination_id: '' });
    loadAll();
  };

  const toggleCandidateActive = async (c: any) => {
    await api.put(`/exams/admin/candidates/${c.id}`, { is_active: !c.is_active });
    loadAll();
  };

  const bulkUploadCandidates = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    if (exams[0]?.id) fd.append('examination_id', String(exams[0].id));
    const { data } = await api.post('/exams/admin/candidates/bulk-upload', fd);
    setBulkErrors(data.errors || []);
    loadAll();
    e.target.value = '';
  };

  const createQuestion = async (e: React.FormEvent, keepOpen = false) => {
    e.preventDefault();
    await api.post('/exams/admin/questions', qForm);
    setQForm((f) => ({ ...f, question_text: '', option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A' }));
    if (!keepOpen) setShowQModal(false);
    loadAll();
  };

  const bulkUploadQuestions = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    if (qExamFilter) fd.append('examination_id', qExamFilter);
    const { data } = await api.post('/exams/admin/questions/bulk-upload', fd);
    setBulkErrors(data.errors || []);
    loadAll();
    e.target.value = '';
  };

  const openEditExam = (ex: any) => {
    const toIstInput = (raw: string) => {
      const d = new Date(String(raw).replace(' ', 'T') + (String(raw).includes('Z') ? '' : 'Z'));
      const ist = new Date(d.getTime() + 330 * 60000);
      return ist.toISOString().slice(0, 16);
    };
    setEditingExamId(ex.id);
    setExamForm({
      name: ex.name,
      description: ex.description || '',
      total_questions: String(ex.total_questions),
      duration_minutes: String(ex.duration_minutes),
      marks_per_question: Number(ex.marks_per_question || 1),
      passing_marks: String(ex.passing_marks),
      negative_marking_enabled: Boolean(ex.negative_marking_enabled),
      negative_marks: Number(ex.negative_marks || 0),
      start_time: toIstInput(ex.start_time),
      end_time: toIstInput(ex.end_time),
      assign_all_candidates: false,
    });
    setShowExamModal(true);
  };

  const createExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const startIso = new Date(`${examForm.start_time}:00+05:30`).toISOString();
    const endIso = new Date(`${examForm.end_time}:00+05:30`).toISOString();
    const payload = {
      ...examForm,
      total_questions: Math.max(1, Number(examForm.total_questions || 60)),
      duration_minutes: Math.max(1, Number(examForm.duration_minutes || 30)),
      passing_marks: Math.max(1, Number(examForm.passing_marks || 30)),
      start_time: startIso,
      end_time: endIso,
    };
    if (editingExamId) {
      await api.put(`/exams/admin/examinations/${editingExamId}`, payload);
      setEditingExamId(null);
    } else {
      await api.post('/exams/admin/examinations', payload);
      setCreatedExamLink(`${window.location.origin}/candidate/login`);
    }
    setShowExamModal(false);
    loadAll();
  };

  const controlExam = async (id: number, action: 'publish' | 'open' | 'close') => {
    await api.put(`/exams/admin/examinations/${id}/control`, { action });
    loadAll();
  };

  const downloadFile = (path: string, filename: string) => {
    fetch(`${API_BASE}/api${path}`, { headers: { Authorization: `Bearer ${getActiveToken()}` } })
      .then((r) => r.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
      });
  };

  const copyExamLink = (token: string) => {
    const full = `${window.location.origin}/exam/${token}`;
    navigator.clipboard.writeText(full);
    alert(`Copied candidate exam link:\n${full}`);
  };

  const s = overview.stats || {};

  return (
    <AdminShell title="Online Examination Management">
      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'candidates', label: `Candidates (${candidates.length})` },
          { id: 'questions', label: `Question Bank (${questions.length})` },
          { id: 'exams', label: `Examinations (${exams.length})` },
          { id: 'results', label: `Results & Export (${results.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
              tab === t.id ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {bulkErrors.length > 0 && (
        <div className="mb-4 p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
          <div className="flex justify-between font-semibold mb-1">
            <span>Bulk Upload Validation Warnings ({bulkErrors.length})</span>
            <button onClick={() => setBulkErrors([])}><X className="w-4 h-4" /></button>
          </div>
          <ul className="list-disc pl-4 space-y-0.5 max-h-28 overflow-y-auto">
            {bulkErrors.map((err, i) => <li key={i}>{err}</li>)}
          </ul>
        </div>
      )}

      {createdExamLink && (
        <div className="mb-4 p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 flex flex-wrap justify-between items-center gap-3">
          <div>
            <div className="font-bold text-sm mb-0.5">Examination Created! Share Candidate Test Login Link:</div>
            <code className="bg-white px-2.5 py-1 rounded border border-indigo-200 font-semibold text-indigo-700 inline-block mt-1">
              {createdExamLink}
            </code>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(createdExamLink);
                alert(`Copied Test Login Link:\n${createdExamLink}`);
              }}
              className="btn-primary text-xs py-1.5"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Test Link
            </button>
            <button onClick={() => setCreatedExamLink(null)}><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      {createdCreds && (
        <div className="mb-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex justify-between items-start">
          <div>
            <div className="font-bold text-sm mb-1">Candidate Credentials Created</div>
            <div>Name: <strong>{createdCreds.name}</strong> | Username: <strong>{createdCreds.username}</strong> | Password: <strong>{createdCreds.tempPassword}</strong></div>
            <div className="mt-1">Candidate Test Login Link: <code className="bg-white px-2 py-0.5 rounded">{window.location.origin}/candidate/login</code></div>
          </div>
          <button onClick={() => setCreatedCreds(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
            {[
              { label: 'Total Candidates', value: s.totalCandidates ?? 0, accent: 'border-t-4 border-t-indigo-500', icon: <Users className="w-5 h-5 text-indigo-600" /> },
              { label: 'Total Questions', value: s.totalQuestions ?? 0, accent: 'border-t-4 border-t-orange-500', icon: <BookOpen className="w-5 h-5 text-orange-600" /> },
              { label: 'Completed Tests', value: s.totalCompletedTests ?? 0, accent: 'border-t-4 border-t-sky-500', icon: <Award className="w-5 h-5 text-sky-600" /> },
              { label: 'Passed', value: s.totalPassed ?? 0, accent: 'border-t-4 border-t-emerald-500', icon: <CheckCircle2 className="w-5 h-5 text-emerald-600" /> },
              { label: 'Failed', value: s.totalFailed ?? 0, accent: 'border-t-4 border-t-rose-500', icon: <XCircle className="w-5 h-5 text-rose-600" /> },
              { label: 'Active Exams', value: s.activeExams ?? 0, accent: 'border-t-4 border-t-violet-500', icon: <Play className="w-5 h-5 text-violet-600" /> },
            ].map((c) => (
              <div key={c.label} className={`card p-4 ${c.accent} flex items-center justify-between`}>
                <div>
                  <div className="text-xs text-slate-500">{c.label}</div>
                  <div className="text-2xl font-bold text-slate-900 mt-1">{c.value}</div>
                </div>
                {c.icon}
              </div>
            ))}
          </div>

          <div className="card p-5">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-slate-900">Examinations — Admin Open/Close Controls</h2>
              <button onClick={() => setShowExamModal(true)} className="btn-primary text-xs"><Plus className="w-4 h-4" /> Create Examination</button>
            </div>
            {exams.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-sm">No examinations scheduled yet.</div>
            ) : (
              <div className="space-y-3">
                {exams.map((ex) => (
                  <div key={ex.id} className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{ex.name}</span>
                        <StatusBadge value={ex.status} />
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {ex.total_questions} Questions · {ex.duration_minutes} mins · Pass: {ex.passing_marks} · Assigned: {ex.assigned_count} · Start: {formatIst(ex.start_time)} IST
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {ex.status !== 'open' ? (
                        <button onClick={() => controlExam(ex.id, 'open')} className="btn-primary bg-emerald-600 hover:bg-emerald-700 text-xs">
                          <Play className="w-3.5 h-3.5" /> OPEN EXAMINATION
                        </button>
                      ) : (
                        <button onClick={() => controlExam(ex.id, 'close')} className="btn-danger text-xs">
                          <Square className="w-3.5 h-3.5" /> CLOSE EXAMINATION
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CANDIDATES TAB */}
      {tab === 'candidates' && (
        <div>
          <div className="card p-4 mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex items-center flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input className="input pl-10" placeholder="Search candidates by name, username, email..." value={candSearch} onChange={(e) => setCandSearch(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <label className="btn-secondary cursor-pointer text-xs">
                <Upload className="w-4 h-4" /> Bulk Excel/CSV
                <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={bulkUploadCandidates} />
              </label>
              <button onClick={() => setShowCandModal(true)} className="btn-primary text-xs">
                <Plus className="w-4 h-4" /> Add Candidate
              </button>
            </div>
          </div>

          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gradient-to-r from-indigo-50/70 to-orange-50/50 text-left text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Assigned Exam Links</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {candidates.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-700">{c.username}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{c.name}</div>
                      <div className="text-xs text-slate-500">{c.email || '—'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {(c.assignments || []).map((a: any) => (
                          <button
                            key={a.id}
                            onClick={() => copyExamLink(a.access_token)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-medium"
                            title="Copy individual exam link"
                          >
                            <Copy className="w-3 h-3" /> {a.exam_name}
                          </button>
                        ))}
                        {(!c.assignments || c.assignments.length === 0) && <span className="text-xs text-slate-400">Not assigned</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => toggleCandidateActive(c)}
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${c.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}
                      >
                        {c.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={async () => {
                          if (!confirm('Delete candidate permanently?')) return;
                          await api.delete(`/exams/admin/candidates/${c.id}`);
                          loadAll();
                        }}
                        className="p-1.5 rounded text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* QUESTION BANK TAB */}
      {tab === 'questions' && (
        <div>
          <div className="card p-4 mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <div className="relative flex items-center flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input className="input pl-10" placeholder="Search questions..." value={qSearch} onChange={(e) => setQSearch(e.target.value)} />
              </div>
              <select className="input w-56" value={qExamFilter} onChange={(e) => setQExamFilter(e.target.value)}>
                <option value="">All Examinations</option>
                {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => downloadFile('/exams/admin/questions/template', 'exam-questions-template.xlsx')} className="btn-secondary text-xs">
                <Download className="w-4 h-4" /> Sample Template
              </button>
              <label className="btn-secondary cursor-pointer text-xs">
                <Upload className="w-4 h-4" /> Bulk Excel/CSV
                <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={bulkUploadQuestions} />
              </label>
              <button onClick={() => setShowQModal(true)} className="btn-primary text-xs">
                <Plus className="w-4 h-4" /> Add Question
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {questions.map((q, idx) => (
              <div key={q.id} className="card p-4 flex justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-bold text-indigo-600">Q{idx + 1}</span>
                    {q.examination_name && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] bg-indigo-50 text-indigo-700 font-medium">{q.examination_name}</span>
                    )}
                  </div>
                  <div className="font-semibold text-sm text-slate-900">{q.question_text}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-2 text-xs">
                    {['A', 'B', 'C', 'D'].map((opt) => {
                      const val = q[`option_${opt.toLowerCase()}`];
                      const isCorr = q.correct_option === opt;
                      return (
                        <div key={opt} className={`px-2.5 py-1 rounded border ${isCorr ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold' : 'bg-slate-50 border-slate-200'}`}>
                          <strong>{opt}.</strong> {val}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <button
                  onClick={async () => {
                    if (!confirm('Delete this question?')) return;
                    await api.delete(`/exams/admin/questions/${q.id}`);
                    loadAll();
                  }}
                  className="p-2 text-rose-600 hover:bg-rose-50 rounded h-fit"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EXAMINATIONS TAB */}
      {tab === 'exams' && (
        <div>
          <div className="flex justify-between items-center mb-4">
            <p className="text-sm text-slate-600">Schedule examinations and manually control OPEN / CLOSE access.</p>
            <button onClick={() => setShowExamModal(true)} className="btn-primary text-xs"><Plus className="w-4 h-4" /> Create Examination</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {exams.map((ex) => (
              <div key={ex.id} className="card p-5 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <h3 className="font-bold text-slate-900">{ex.name}</h3>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge value={ex.status} />
                      <button onClick={() => openEditExam(ex)} className="p-1.5 rounded hover:bg-indigo-50 text-indigo-600" title="Edit Examination">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={async () => {
                          if (!confirm('Delete this examination permanently?')) return;
                          await api.delete(`/exams/admin/examinations/${ex.id}`);
                          loadAll();
                        }}
                        className="p-1.5 rounded hover:bg-rose-50 text-rose-600"
                        title="Delete Examination"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 p-3 rounded-lg bg-slate-50 text-xs space-y-1 text-slate-600">
                    <div>Questions: <strong>{ex.total_questions}</strong> | Duration: <strong>{ex.duration_minutes} mins</strong> | Pass: <strong>{ex.passing_marks}</strong></div>
                    <div>Start (IST): <strong>{formatIst(ex.start_time)}</strong></div>
                    <div>End (IST): <strong>{formatIst(ex.end_time)}</strong></div>
                    <div>Assigned Candidates: <strong>{ex.assigned_count}</strong> | Attempts: <strong>{ex.attempt_count}</strong></div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-slate-100">
                  {ex.status !== 'open' ? (
                    <button onClick={() => controlExam(ex.id, 'open')} className="btn-primary bg-emerald-600 hover:bg-emerald-700 text-xs">
                      <Play className="w-3.5 h-3.5" /> OPEN EXAMINATION
                    </button>
                  ) : (
                    <button onClick={() => controlExam(ex.id, 'close')} className="btn-danger text-xs">
                      <Square className="w-3.5 h-3.5" /> CLOSE EXAMINATION
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      await api.post(`/exams/admin/examinations/${ex.id}/assign`, { assign_all: true });
                      loadAll();
                    }}
                    className="btn-secondary text-xs"
                  >
                    Assign All Candidates
                  </button>
                  <button
                    onClick={() => {
                      const link = `${window.location.origin}/candidate/login`;
                      navigator.clipboard.writeText(link);
                      alert(`Copied Candidate Test Login Link:\n${link}`);
                    }}
                    className="btn-secondary text-xs"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Test Link
                  </button>
                  <button
                    onClick={async () => {
                      await api.post(`/exams/admin/examinations/${ex.id}/send-emails`, {});
                    }}
                    className="btn-secondary text-xs"
                  >
                    <Mail className="w-3.5 h-3.5" /> Notify Candidates
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RESULTS TAB */}
      {tab === 'results' && (
        <div className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex flex-wrap gap-2">
              <input className="input w-56" placeholder="Search candidate..." value={resSearch} onChange={(e) => setResSearch(e.target.value)} />
              <select className="input w-40" value={resFilter} onChange={(e) => setResFilter(e.target.value)}>
                <option value="">All Status</option>
                <option value="pass">PASS</option>
                <option value="fail">FAIL</option>
                <option value="not_attended">Not Attended</option>
              </select>
              <select className="input w-52" value={resExamId} onChange={(e) => setResExamId(e.target.value)}>
                <option value="">All Examinations</option>
                {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
              </select>
            </div>
            <button onClick={() => downloadFile(`/exams/admin/results/export${resExamId ? `?examination_id=${resExamId}` : ''}`, 'exam-results.xlsx')} className="btn-primary bg-emerald-600 hover:bg-emerald-700 text-xs">
              <Download className="w-4 h-4" /> Export Excel
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Candidate</th>
                  <th className="px-3 py-2.5">Examination</th>
                  <th className="px-3 py-2.5">Score</th>
                  <th className="px-3 py-2.5">%</th>
                  <th className="px-3 py-2.5">Result</th>
                  <th className="px-3 py-2.5 text-right">Answers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map((r) => (
                  <tr key={r.assignment_id}>
                    <td className="px-3 py-2.5">
                      <div className="font-medium">{r.candidate_name}</div>
                      <div className="text-xs text-slate-400 font-mono">{r.username}</div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{r.examination_name}</td>
                    <td className="px-3 py-2.5 font-semibold">{r.session_id ? `${r.marks_obtained} / ${r.total_marks}` : '—'}</td>
                    <td className="px-3 py-2.5">{r.session_id ? `${r.percentage}%` : '—'}</td>
                    <td className="px-3 py-2.5">
                      {!r.session_id ? (
                        <StatusBadge value="not_attended" />
                      ) : r.session_status === 'in_progress' ? (
                        <StatusBadge value="in_progress" />
                      ) : (
                        <StatusBadge value={r.passed ? 'pass' : 'fail'} />
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {r.session_id && (
                        <button
                          onClick={async () => {
                            const { data } = await api.get(`/exams/admin/results/${r.session_id}/answers`);
                            setViewAnswers(data.answers || []);
                          }}
                          className="btn-secondary text-xs py-1 px-2.5"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREATE CANDIDATE MODAL */}
      {showCandModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">Add Candidate</h2>
              <button onClick={() => setShowCandModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={createCandidate} className="space-y-3">
              <div>
                <label className="label">Full Name</label>
                <input className="input" value={candForm.name} onChange={(e) => setCandForm({ ...candForm, name: e.target.value })} required />
              </div>
              <div>
                <label className="label">Email (Optional)</label>
                <input type="email" className="input" value={candForm.email} onChange={(e) => setCandForm({ ...candForm, email: e.target.value })} />
              </div>
              <div>
                <label className="label">Username (Leave blank to auto-generate)</label>
                <input className="input" placeholder="e.g. CAND101" value={candForm.username} onChange={(e) => setCandForm({ ...candForm, username: e.target.value })} />
              </div>
              <div>
                <label className="label">Password (Leave blank to auto-generate)</label>
                <PasswordInput value={candForm.password} onChange={(val) => setCandForm({ ...candForm, password: val })} placeholder="Auto-generated if blank" />
              </div>
              <div>
                <label className="label">Assign to Examination (Optional)</label>
                <select className="input" value={candForm.examination_id} onChange={(e) => setCandForm({ ...candForm, examination_id: e.target.value })}>
                  <option value="">Select Examination</option>
                  {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowCandModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Create Candidate</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE QUESTION MODAL */}
      {showQModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">Add MCQ Question</h2>
              <button onClick={() => setShowQModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={(e) => createQuestion(e, false)} className="space-y-3">
              <div>
                <label className="label">Select Examination</label>
                <select
                  className="input"
                  value={qForm.examination_id}
                  onChange={(e) => setQForm({ ...qForm, examination_id: e.target.value })}
                  required
                >
                  <option value="">Choose an Examination</option>
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>{ex.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Question</label>
                <textarea className="input" rows={2} value={qForm.question_text} onChange={(e) => setQForm({ ...qForm, question_text: e.target.value })} required />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div><label className="label">Option A</label><input className="input" value={qForm.option_a} onChange={(e) => setQForm({ ...qForm, option_a: e.target.value })} required /></div>
                <div><label className="label">Option B</label><input className="input" value={qForm.option_b} onChange={(e) => setQForm({ ...qForm, option_b: e.target.value })} required /></div>
                <div><label className="label">Option C</label><input className="input" value={qForm.option_c} onChange={(e) => setQForm({ ...qForm, option_c: e.target.value })} required /></div>
                <div><label className="label">Option D</label><input className="input" value={qForm.option_d} onChange={(e) => setQForm({ ...qForm, option_d: e.target.value })} required /></div>
              </div>
              <div>
                <label className="label">Correct Answer</label>
                <select className="input" value={qForm.correct_option} onChange={(e) => setQForm({ ...qForm, correct_option: e.target.value })}>
                  <option value="A">Option A</option>
                  <option value="B">Option B</option>
                  <option value="C">Option C</option>
                  <option value="D">Option D</option>
                </select>
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowQModal(false)} className="btn-secondary">Cancel</button>
                <button
                  type="button"
                  onClick={(e) => {
                    const formEl = e.currentTarget.closest('form');
                    if (formEl && formEl.reportValidity()) {
                      createQuestion(e as any, true);
                    }
                  }}
                  className="btn-secondary border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                >
                  Save & Add Next
                </button>
                <button type="submit" className="btn-primary">Save & Close</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE EXAMINATION MODAL */}
      {showExamModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">Schedule New Examination</h2>
              <button onClick={() => setShowExamModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={createExam} className="space-y-3.5">
              <div>
                <label className="label">Examination Name</label>
                <input className="input" value={examForm.name} onChange={(e) => setExamForm({ ...examForm, name: e.target.value })} required />
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => handleTotalQuestionsChange('60')} className="btn-secondary text-xs py-1">Preset: 60 Qs / 30 Mins</button>
                <button type="button" onClick={() => handleTotalQuestionsChange('30')} className="btn-secondary text-xs py-1">Preset: 30 Qs / 15 Mins</button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="label">Total Questions</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="input"
                    placeholder="e.g. 60"
                    value={examForm.total_questions}
                    onChange={(e) => handleTotalQuestionsChange(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="label">Duration (Mins)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="input"
                    placeholder="Auto"
                    value={examForm.duration_minutes}
                    onChange={(e) => setExamForm({ ...examForm, duration_minutes: e.target.value.replace(/[^0-9]/g, '') })}
                    required
                  />
                </div>
                <div>
                  <label className="label">Passing Marks</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="input"
                    placeholder="Auto"
                    value={examForm.passing_marks}
                    onChange={(e) => setExamForm({ ...examForm, passing_marks: e.target.value.replace(/[^0-9]/g, '') })}
                    required
                  />
                </div>
              </div>
              <div>
                <label className="label">Start Date & Time (IST)</label>
                <DateTimeDropdown value={examForm.start_time} onChange={(val) => setExamForm({ ...examForm, start_time: val })} />
              </div>
              <div>
                <label className="label">End Date & Time (IST)</label>
                <DateTimeDropdown value={examForm.end_time} onChange={(val) => setExamForm({ ...examForm, end_time: val })} />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input type="checkbox" checked={examForm.assign_all_candidates} onChange={(e) => setExamForm({ ...examForm, assign_all_candidates: e.target.checked })} />
                Assign to all active candidates and generate unique exam links
              </label>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowExamModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Schedule Examination</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW ANSWERS MODAL */}
      {viewAnswers && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">Candidate Submitted Answers ({viewAnswers.length})</h2>
              <button onClick={() => setViewAnswers(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-2.5">
              {viewAnswers.map((a, idx) => (
                <div key={a.id} className={`p-3 rounded-lg border text-xs ${a.is_correct ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'}`}>
                  <div className="font-semibold text-slate-900">Q{idx + 1}. {a.question_text}</div>
                  <div className="mt-1">Selected: <strong>{a.selected_option}</strong> | Correct: <strong>{a.correct_option}</strong> | Marks: <strong>{a.marks_awarded}</strong></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
};
