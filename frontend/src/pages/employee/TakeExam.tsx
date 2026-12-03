import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Maximize, AlertTriangle, Clock, CheckCircle2, ShieldAlert } from 'lucide-react';
import api from '../../api/client';

export const TakeExam: React.FC = () => {
  const { testId } = useParams();
  const navigate = useNavigate();

  const [started, setStarted] = useState(false);
  const [examData, setExamData] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<number, { answer_text?: string; selected_option_ids?: number[] }>>({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [warning, setWarning] = useState('');
  const [terminatedMsg, setTerminatedMsg] = useState('');
  const [error, setError] = useState('');
  const attemptIdRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const startExam = async () => {
    setError('');
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen().catch(() => {});
      }
      const { data } = await api.post(`/tests/${testId}/start`);
      setExamData(data);
      attemptIdRef.current = data.attempt.id;
      activeRef.current = true;
      setRemainingSec(data.remainingSeconds);

      const initialAns: Record<number, any> = {};
      for (const q of data.questions) {
        if (q.savedAnswer) initialAns[q.id] = q.savedAnswer;
      }
      setAnswers(initialAns);
      setStarted(true);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not start examination');
    }
  };

  const reportViolation = async (violation_type: string, details: string) => {
    if (!activeRef.current || !attemptIdRef.current) return;
    try {
      const { data } = await api.post(`/tests/attempts/${attemptIdRef.current}/violation`, {
        violation_type,
        details,
      });
      if (data.terminated) {
        activeRef.current = false;
        setRemainingSec(0);
        setTerminatedMsg(data.message || 'Your examination has been terminated due to a security violation.');
      } else {
        setWarning(data.message);
      }
    } catch {
      // ignore
    }
  };

  // Security listeners: Page Visibility API, Fullscreen exit, BeforeUnload
  useEffect(() => {
    if (!started) return;

    const onVisibility = () => {
      if (document.hidden && activeRef.current) {
        reportViolation('tab_switch', 'User switched browser tab or minimized window');
      }
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement && activeRef.current) {
        reportViolation('fullscreen_exit', 'User exited full-screen examination mode');
      }
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (activeRef.current) {
        reportViolation('page_reload', 'User attempted to reload or leave exam page');
        e.preventDefault();
        e.returnValue = '';
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('fullscreenchange', onFullscreen);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('fullscreenchange', onFullscreen);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [started]);

  // Countdown timer
  useEffect(() => {
    if (!started || terminatedMsg) return;
    const timer = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [started, terminatedMsg]);

  const saveAnswer = async (questionId: number, payload: { answer_text?: string; selected_option_ids?: number[] }) => {
    setAnswers((prev) => ({ ...prev, [questionId]: payload }));
    if (!attemptIdRef.current || !activeRef.current) return;
    try {
      await api.post(`/tests/attempts/${attemptIdRef.current}/answer`, {
        question_id: questionId,
        ...payload,
      });
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (auto = false) => {
    if (!attemptIdRef.current || !activeRef.current) return;
    if (!auto && !confirm('Submit your examination now? You cannot change answers after submission.')) return;
    activeRef.current = false;
    await api.post(`/tests/attempts/${attemptIdRef.current}/submit`);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    navigate('/employee/tests');
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (terminatedMsg) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-md w-full p-8 text-center">
          <ShieldAlert className="w-12 h-12 text-rose-600 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-slate-900">Examination Terminated</h1>
          <p className="text-sm text-rose-700 mt-2">{terminatedMsg}</p>
          <p className="text-xs text-slate-500 mt-3">Your last saved answers have been recorded. Contact Admin if you need another attempt.</p>
          <button onClick={() => navigate('/employee/tests')} className="btn-primary mt-6 w-full">
            Return to Tests Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-lg w-full p-8">
          <div className="flex items-center gap-3 mb-4">
            <Maximize className="w-7 h-7 text-indigo-600" />
            <h1 className="text-xl font-bold text-slate-900">Secure Examination Mode</h1>
          </div>
          {error && <div className="mb-4 p-3 rounded-lg bg-rose-50 text-rose-700 text-sm">{error}</div>}
          <ul className="text-sm text-slate-600 space-y-2 mb-6 list-disc pl-5">
            <li>Clicking <strong>Enter Full-Screen & Start</strong> will launch full-screen mode.</li>
            <li>Switching browser tabs, exiting full-screen, or reloading the page is monitored and logged.</li>
            <li>Exceeding the configured violation limit will automatically submit or terminate your exam.</li>
            <li>Your answers are auto-saved and the timer is controlled by server time.</li>
          </ul>
          <div className="flex gap-3">
            <button onClick={() => navigate('/employee/tests')} className="btn-secondary flex-1">Cancel</button>
            <button onClick={startExam} className="btn-primary flex-1">Enter Full-Screen & Start</button>
          </div>
        </div>
      </div>
    );
  }

  const questions = examData?.questions || [];
  const answeredCount = questions.filter((q: any) => {
    const a = answers[q.id];
    return Boolean(a?.answer_text?.trim() || (a?.selected_option_ids && a.selected_option_ids.length > 0));
  }).length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-slate-900 text-white px-6 py-3 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-30">
        <div>
          <div className="font-bold">{examData.test.name}</div>
          <div className="text-xs text-slate-400">
            Answered: {answeredCount} / {questions.length} · Unanswered: {questions.length - answeredCount}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono font-bold text-sm ${
            remainingSec < 120 ? 'bg-rose-600' : 'bg-indigo-600'
          }`}>
            <Clock className="w-4 h-4" /> {formatTimer(remainingSec)}
          </div>
          <button onClick={() => handleSubmit(false)} className="btn-primary bg-emerald-600 hover:bg-emerald-700">
            <CheckCircle2 className="w-4 h-4" /> Submit Exam
          </button>
        </div>
      </header>

      {warning && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-3 text-amber-800 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{warning}</span>
        </div>
      )}

      <main className="max-w-4xl w-full mx-auto p-6 space-y-5">
        {questions.map((q: any, idx: number) => {
          const ans = answers[q.id] || {};
          return (
            <div key={q.id} className="card p-6">
              <div className="flex justify-between items-start gap-2 mb-2">
                <div className="font-bold text-slate-900">Q{idx + 1}. {q.title}</div>
                <span className="text-xs font-semibold text-indigo-600">{q.marks} Marks</span>
              </div>
              <p className="text-sm text-slate-700 mb-4 whitespace-pre-wrap">{q.description}</p>

              {q.options?.length > 0 ? (
                <div className="space-y-2">
                  {q.options.map((opt: any) => {
                    const selected = (ans.selected_option_ids || []).includes(opt.id);
                    const isMulti = q.question_type === 'multiple_select';
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer text-sm ${
                          selected ? 'bg-indigo-50 border-indigo-400 font-medium' : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type={isMulti ? 'checkbox' : 'radio'}
                          name={`q-${q.id}`}
                          checked={selected}
                          onChange={() => {
                            const current = ans.selected_option_ids || [];
                            const next = isMulti
                              ? selected ? current.filter((id) => id !== opt.id) : [...current, opt.id]
                              : [opt.id];
                            saveAnswer(q.id, { selected_option_ids: next });
                          }}
                        />
                        <span><strong>{opt.option_label}.</strong> {opt.option_text}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <textarea
                  className="input font-mono text-sm"
                  rows={q.question_type === 'coding' || q.question_type === 'long_answer' ? 6 : 3}
                  placeholder="Type your answer here..."
                  value={ans.answer_text || ''}
                  onChange={(e) => saveAnswer(q.id, { answer_text: e.target.value })}
                />
              )}
            </div>
          );
        })}
      </main>
    </div>
  );
};
