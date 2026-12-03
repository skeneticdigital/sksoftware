import React, { useEffect, useState } from 'react';
import { Plus, Eye, Trash2, RefreshCw, X, CheckCircle } from 'lucide-react';
import api from '../../api/client';
import { AdminShell } from './AdminShell';
import { DateTimeDropdown } from '../../components/DateTimeDropdowns';

export const AdminTests: React.FC = () => {
  const [tests, setTests] = useState<any[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedTestAttempts, setSelectedTestAttempts] = useState<any>(null);
  const [gradingAttempt, setGradingAttempt] = useState<any>(null);
  const [gradeInputs, setGradeInputs] = useState<Record<number, { marks_awarded: number; grader_feedback: string }>>({});

  const nowLocal = new Date();
  const in2Hours = new Date(Date.now() + 2 * 3600000);
  const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  const [form, setForm] = useState({
    name: '',
    description: '',
    instructions: 'Enter full-screen mode before starting. Do not switch tabs or exit full-screen.',
    passing_marks: 2,
    start_time: toLocalInput(nowLocal),
    end_time: toLocalInput(in2Hours),
    duration_minutes: 30,
    max_attempts: 1,
    random_question_order: false,
    random_answer_order: false,
    fixed_start_mode: false,
    allowed_violations: 0,
    violation_action: 'terminate',
    show_result_immediately: true,
    allow_answer_review: true,
    assignment_scope: 'all',
    question_ids: [] as number[],
    employee_ids: [] as number[],
    department_ids: [] as number[],
  });

  const loadAll = async () => {
    const [tRes, qRes, eRes, dRes] = await Promise.all([
      api.get('/tests/admin'),
      api.get('/questions'),
      api.get('/employees', { params: { limit: 200 } }),
      api.get('/employees/departments'),
    ]);
    setTests(tRes.data.tests || []);
    setQuestions(qRes.data.questions || []);
    setEmployees(eRes.data.employees || []);
    setDepartments(dRes.data.departments || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleQuestion = (id: number) => {
    setForm((f) => ({
      ...f,
      question_ids: f.question_ids.includes(id) ? f.question_ids.filter((x) => x !== id) : [...f.question_ids, id],
    }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.question_ids.length === 0) return alert('Select at least one question');
    await api.post('/tests/admin', {
      ...form,
      start_time: new Date(form.start_time).toISOString(),
      end_time: new Date(form.end_time).toISOString(),
    });
    setShowCreate(false);
    setForm({ ...form, name: '', description: '', question_ids: [] });
    loadAll();
  };

  const viewAttempts = async (test: any) => {
    const { data } = await api.get(`/tests/admin/${test.id}/attempts`);
    setSelectedTestAttempts({ test, ...data });
  };

  const grantExtraAttempt = async (testId: number, employeeId: number) => {
    await api.post(`/tests/admin/${testId}/grant-attempt/${employeeId}`);
    alert('Extra attempt granted.');
  };

  const openGrading = async (attemptId: number) => {
    const { data } = await api.get(`/tests/admin/attempts/${attemptId}/answers`);
    setGradingAttempt(data);
    const init: Record<number, { marks_awarded: number; grader_feedback: string }> = {};
    for (const a of data.answers) {
      init[a.id] = { marks_awarded: Number(a.marks_awarded || 0), grader_feedback: a.grader_feedback || '' };
    }
    setGradeInputs(init);
  };

  const saveGrading = async () => {
    const grades = Object.entries(gradeInputs).map(([answer_id, val]) => ({
      answer_id: Number(answer_id),
      ...val,
    }));
    await api.put(`/tests/admin/attempts/${gradingAttempt.attempt.id}/grade`, { grades });
    alert('Grades saved and total marks updated.');
    setGradingAttempt(null);
    if (selectedTestAttempts) viewAttempts(selectedTestAttempts.test);
  };

  return (
    <AdminShell title="Online Examination & Test Management">
      <div className="flex justify-between items-center mb-5">
        <p className="text-sm text-slate-600">Create scheduled tests with full-screen & tab-switch security monitoring.</p>
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <Plus className="w-4 h-4" /> Create Test
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {tests.length === 0 ? (
          <div className="card p-10 text-center text-slate-400 col-span-2">No tests created yet.</div>
        ) : (
          tests.map((t) => (
            <div key={t.id} className="card p-5 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start gap-2">
                  <h3 className="font-bold text-slate-900">{t.name}</h3>
                  <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                    {t.duration_minutes} mins
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{t.description}</p>
                <div className="grid grid-cols-2 gap-2 mt-3 text-xs text-slate-600 bg-slate-50 p-3 rounded-lg">
                  <div>Start: <strong>{new Date(t.start_time).toLocaleString()}</strong></div>
                  <div>End: <strong>{new Date(t.end_time).toLocaleString()}</strong></div>
                  <div>Marks: <strong>{t.total_marks} (Pass: {t.passing_marks})</strong></div>
                  <div>Questions: <strong>{t.question_count}</strong> | Assigned: <strong>{t.assigned_count}</strong></div>
                  <div>Allowed Violations: <strong>{t.allowed_violations} ({t.violation_action})</strong></div>
                  <div>Attempts Taken: <strong>{t.attempt_count}</strong></div>
                </div>
              </div>
              <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-slate-100">
                <button onClick={() => viewAttempts(t)} className="btn-secondary text-xs">
                  <Eye className="w-3.5 h-3.5" /> Attempts & Violations
                </button>
                <button
                  onClick={async () => {
                    if (confirm('Delete this test?')) {
                      await api.delete(`/tests/admin/${t.id}`);
                      loadAll();
                    }
                  }}
                  className="p-2 rounded-lg text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create Test Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-3xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">Create Examination</h2>
              <button onClick={() => setShowCreate(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Test Name</label>
                  <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </div>
                <div>
                  <label className="label">Passing Marks</label>
                  <input type="number" className="input" value={form.passing_marks} onChange={(e) => setForm({ ...form, passing_marks: Number(e.target.value) })} />
                </div>
              </div>
              <div>
                <label className="label">Description</label>
                <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label">Start Date & Time</label>
                  <DateTimeDropdown value={form.start_time} onChange={(val) => setForm({ ...form, start_time: val })} />
                </div>
                <div>
                  <label className="label">End Date & Time</label>
                  <DateTimeDropdown value={form.end_time} onChange={(val) => setForm({ ...form, end_time: val })} />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="label">Duration (Minutes)</label>
                  <input type="number" className="input" value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })} required />
                </div>
                <div>
                  <label className="label">Max Attempts</label>
                  <input type="number" min={1} className="input" value={form.max_attempts} onChange={(e) => setForm({ ...form, max_attempts: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="label">Allowed Violations</label>
                  <input type="number" min={0} className="input" value={form.allowed_violations} onChange={(e) => setForm({ ...form, allowed_violations: Number(e.target.value) })} />
                </div>
              </div>
              <div>
                <label className="label">Violation Action</label>
                <select className="input" value={form.violation_action} onChange={(e) => setForm({ ...form, violation_action: e.target.value })}>
                  <option value="terminate">Terminate Immediately</option>
                  <option value="auto_submit">Auto-Submit Answers</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.random_question_order} onChange={(e) => setForm({ ...form, random_question_order: e.target.checked })} /> Random Question Order</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.random_answer_order} onChange={(e) => setForm({ ...form, random_answer_order: e.target.checked })} /> Random Answer Order</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.fixed_start_mode} onChange={(e) => setForm({ ...form, fixed_start_mode: e.target.checked })} /> Fixed Synchronized Start</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.show_result_immediately} onChange={(e) => setForm({ ...form, show_result_immediately: e.target.checked })} /> Show Result Immediately</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.allow_answer_review} onChange={(e) => setForm({ ...form, allow_answer_review: e.target.checked })} /> Allow Answer Review</label>
              </div>

              <div>
                <label className="label">Assign To</label>
                <select className="input mb-2" value={form.assignment_scope} onChange={(e) => setForm({ ...form, assignment_scope: e.target.value })}>
                  <option value="all">All Active Employees</option>
                  <option value="selected">Selected Employees</option>
                </select>
                {form.assignment_scope === 'department' && (
                  <div className="flex flex-wrap gap-2">
                    {departments.map((d) => (
                      <label key={d.id} className="text-xs flex items-center gap-1 px-2 py-1 bg-slate-50 rounded border">
                        <input
                          type="checkbox"
                          checked={form.department_ids.includes(d.id)}
                          onChange={() =>
                            setForm((f) => ({
                              ...f,
                              department_ids: f.department_ids.includes(d.id) ? f.department_ids.filter((x) => x !== d.id) : [...f.department_ids, d.id],
                            }))
                          }
                        />
                        {d.name}
                      </label>
                    ))}
                  </div>
                )}
                {form.assignment_scope === 'selected' && (
                  <div className="max-h-32 overflow-y-auto border rounded-lg p-2 grid grid-cols-2 gap-1 text-xs">
                    {employees.map((e) => (
                      <label key={e.id} className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={form.employee_ids.includes(e.id)}
                          onChange={() =>
                            setForm((f) => ({
                              ...f,
                              employee_ids: f.employee_ids.includes(e.id) ? f.employee_ids.filter((x) => x !== e.id) : [...f.employee_ids, e.id],
                            }))
                          }
                        />
                        {e.employee_code} - {e.name}
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="label">Select Questions ({form.question_ids.length} selected)</label>
                <div className="max-h-48 overflow-y-auto border rounded-lg divide-y">
                  {questions.map((q) => (
                    <label key={q.id} className="flex items-center gap-2 p-2.5 text-xs hover:bg-slate-50 cursor-pointer">
                      <input type="checkbox" checked={form.question_ids.includes(q.id)} onChange={() => toggleQuestion(q.id)} />
                      <span className="font-semibold uppercase text-indigo-600">[{q.question_type}]</span>
                      <span className="flex-1 font-medium">{q.title}</span>
                      <span className="text-slate-500">{q.marks}m</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Publish Test</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Attempts & Violations Modal */}
      {selectedTestAttempts && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-4xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">{selectedTestAttempts.test.name} — Attempts & Violations</h2>
              <button onClick={() => setSelectedTestAttempts(null)}><X className="w-5 h-5" /></button>
            </div>
            <table className="w-full text-sm mb-6">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-600">
                <tr>
                  <th className="p-2.5">Employee</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5">Score</th>
                  <th className="p-2.5">Violations</th>
                  <th className="p-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {selectedTestAttempts.attempts.map((a: any) => (
                  <tr key={a.id}>
                    <td className="p-2.5 font-medium">{a.employee_name} ({a.employee_code})</td>
                    <td className="p-2.5">{a.status}</td>
                    <td className="p-2.5 font-semibold">{a.total_marks_obtained} / {selectedTestAttempts.test.total_marks}</td>
                    <td className="p-2.5 text-rose-600 font-semibold">{a.violation_count}</td>
                    <td className="p-2.5 text-right space-x-2">
                      <button onClick={() => openGrading(a.id)} className="btn-secondary text-xs py-1 px-2.5">
                        <CheckCircle className="w-3.5 h-3.5" /> Grade / Review
                      </button>
                      <button onClick={() => grantExtraAttempt(selectedTestAttempts.test.id, a.employee_id)} className="btn-secondary text-xs py-1 px-2.5">
                        <RefreshCw className="w-3.5 h-3.5" /> +1 Attempt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Manual Grading Modal */}
      {gradingAttempt && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-3xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">Evaluate Attempt — {gradingAttempt.attempt.employee_name}</h2>
              <button onClick={() => setGradingAttempt(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-4">
              {gradingAttempt.answers.map((a: any) => (
                <div key={a.id} className="p-4 border rounded-lg">
                  <div className="font-semibold text-sm">{a.title} <span className="text-xs text-slate-500">({a.question_type} · Max {a.max_marks}m)</span></div>
                  <div className="text-xs text-slate-600 mt-1">Employee Answer: <strong>{a.answer_text || a.selected_option_ids_json || '(No answer)'}</strong></div>
                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <div>
                      <label className="label">Marks Awarded</label>
                      <input
                        type="number"
                        step="0.5"
                        className="input"
                        value={gradeInputs[a.id]?.marks_awarded ?? 0}
                        onChange={(e) =>
                          setGradeInputs({ ...gradeInputs, [a.id]: { ...gradeInputs[a.id], marks_awarded: Number(e.target.value) } })
                        }
                      />
                    </div>
                    <div>
                      <label className="label">Grader Feedback</label>
                      <input
                        className="input"
                        value={gradeInputs[a.id]?.grader_feedback ?? ''}
                        onChange={(e) =>
                          setGradeInputs({ ...gradeInputs, [a.id]: { ...gradeInputs[a.id], grader_feedback: e.target.value } })
                        }
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setGradingAttempt(null)} className="btn-secondary">Cancel</button>
              <button onClick={saveGrading} className="btn-primary">Save Evaluation</button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
};
