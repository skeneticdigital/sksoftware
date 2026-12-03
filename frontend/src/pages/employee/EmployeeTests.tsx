import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Award, Clock, X } from 'lucide-react';
import api from '../../api/client';
import { EmployeeShell } from './EmployeeShell';

export const EmployeeTests: React.FC = () => {
  const navigate = useNavigate();
  const [tests, setTests] = useState<any[]>([]);
  const [resultModal, setResultModal] = useState<any>(null);

  useEffect(() => {
    api.get('/tests/my-tests').then((res) => setTests(res.data.tests || []));
  }, []);

  const viewResult = async (attemptId: number) => {
    const { data } = await api.get(`/tests/attempts/${attemptId}/result`);
    setResultModal(data);
  };

  return (
    <EmployeeShell title="My Examinations & Results">
      {tests.length === 0 ? (
        <div className="card p-10 text-center text-slate-400">No examinations assigned to you.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {tests.map((t) => (
            <div key={t.id} className="card p-5 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start gap-2">
                  <h3 className="font-bold text-slate-900">{t.name}</h3>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase ${
                    t.phase === 'active' ? 'bg-emerald-50 text-emerald-700' :
                    t.phase === 'upcoming' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {t.phase}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{t.description}</p>

                <div className="mt-3 p-3 rounded-lg bg-slate-50 text-xs space-y-1 text-slate-600">
                  <div className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> Duration: <strong>{t.duration_minutes} mins</strong> | Total Marks: <strong>{t.total_marks}</strong></div>
                  <div>Starts: <strong>{new Date(t.start_time).toLocaleString()}</strong></div>
                  <div>Ends: <strong>{new Date(t.end_time).toLocaleString()}</strong></div>
                  <div>Attempts: <strong>{t.attemptsUsed} / {t.maxAllowedAttempts}</strong></div>
                  {t.instructions && <div className="text-slate-500 pt-1 italic">{t.instructions}</div>}
                </div>

                {t.completedAttempts?.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-700">Previous Attempts</div>
                    {t.completedAttempts.map((a: any) => (
                      <div key={a.id} className="flex items-center justify-between text-xs bg-slate-50 px-3 py-2 rounded border border-slate-200">
                        <div>
                          <span className="font-medium">Attempt #{a.attempt_number}</span> · <span className="capitalize">{a.status}</span>
                          {a.total_marks_obtained !== null && (
                            <span className="ml-2 font-bold text-indigo-700">{a.total_marks_obtained}/{t.total_marks} ({a.passed ? 'PASS' : 'FAIL'})</span>
                          )}
                        </div>
                        <button onClick={() => viewResult(a.id)} className="text-indigo-600 font-semibold hover:underline flex items-center gap-1">
                          <Award className="w-3.5 h-3.5" /> Details
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
                {t.canStart ? (
                  <button onClick={() => navigate(`/employee/exam/${t.id}`)} className="btn-primary">
                    <Play className="w-4 h-4" /> {t.activeAttempt ? 'Resume Test' : 'Start Test'}
                  </button>
                ) : (
                  <span className="text-xs text-slate-400 font-medium">
                    {t.phase === 'upcoming' ? 'Waiting for scheduled start time' : 'No attempts available'}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {resultModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">Examination Result</h2>
              <button onClick={() => setResultModal(null)}><X className="w-5 h-5" /></button>
            </div>
            {resultModal.resultHidden ? (
              <p className="text-sm text-slate-600">{resultModal.message}</p>
            ) : (
              <div>
                <div className="p-4 rounded-xl bg-slate-50 mb-4 flex justify-between items-center">
                  <div>
                    <div className="font-bold text-lg">{resultModal.test.name}</div>
                    <div className="text-xs text-slate-500">Status: {resultModal.attempt.status} | Violations: {resultModal.attempt.violation_count}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-indigo-700">{resultModal.attempt.total_marks_obtained} / {resultModal.test.total_marks}</div>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${resultModal.attempt.passed ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      {resultModal.attempt.passed ? 'PASSED' : 'FAILED'}
                    </span>
                  </div>
                </div>
                {resultModal.review?.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="font-semibold text-sm">Answer Review</h3>
                    {resultModal.review.map((r: any, idx: number) => (
                      <div key={idx} className="p-3 border rounded-lg text-xs">
                        <div className="font-semibold">{idx + 1}. {r.title} ({r.marks_awarded}/{r.marks} marks)</div>
                        {r.explanation && <div className="text-slate-500 mt-1">Explanation: {r.explanation}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </EmployeeShell>
  );
};
