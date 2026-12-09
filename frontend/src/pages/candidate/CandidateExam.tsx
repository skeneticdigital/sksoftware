import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { Clock, Lock, CheckCircle2, Award, AlertCircle, Send } from 'lucide-react';
import { API_BASE } from '../../api/client';

export const CandidateExam: React.FC = () => {
  const { accessToken } = useParams();
  const navigate = useNavigate();
  const candToken = localStorage.getItem('sk_candidate_token');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [examState, setExamState] = useState<any>(null);
  const [result, setResult] = useState<any>(null);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<string>('');
  const [remainingSec, setRemainingSec] = useState(0);
  const [questionElapsed, setQuestionElapsed] = useState(0);
  const [submittingAns, setSubmittingAns] = useState(false);
  const [confirmBanner, setConfirmBanner] = useState('');

  useEffect(() => {
    if (!candToken) {
      navigate(`/candidate/login?redirect=/exam/${accessToken}`, { replace: true });
      return;
    }

    axios
      .post(
        `${API_BASE}/api/exams/candidate/session/${accessToken}/start`,
        {},
        { headers: { Authorization: `Bearer ${candToken}` } }
      )
      .then(({ data }) => {
        if (data.alreadyCompleted) {
          setResult({
            candidate_name: data.candidate?.name || 'Candidate',
            examination_name: data.exam?.name || 'Examination',
            ...data.session,
            passed: Boolean(data.session.passed),
          });
        } else {
          setExamState(data);
          setRemainingSec(data.remainingSeconds);
          // Jump to first unanswered question
          const firstOpen = (data.questions || []).findIndex((q: any) => !q.locked);
          setCurrentIdx(firstOpen >= 0 ? firstOpen : 0);
        }
      })
      .catch((err) => {
        setError(err.response?.data?.error || 'Unable to load examination.');
      })
      .finally(() => setLoading(false));
  }, [accessToken, candToken]);

  // Global server-synced countdown timer
  useEffect(() => {
    if (!examState || result) return;
    const t = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          handleFinalSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [examState, result]);

  // Per-question 5-second minimum answer timer
  useEffect(() => {
    setQuestionElapsed(0);
    setSelectedOpt('');
    if (!examState || result) return;
    const q = examState.questions[currentIdx];
    if (q?.locked) return;

    const t = setInterval(() => {
      setQuestionElapsed((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [currentIdx, examState?.session?.id]);

  const handleLockAnswer = async () => {
    if (!examState || !selectedOpt || questionElapsed < 5) return;
    const q = examState.questions[currentIdx];
    if (q.locked) return;

    setSubmittingAns(true);
    try {
      await axios.post(
        `${API_BASE}/api/exams/candidate/session/${examState.session.id}/answer`,
        {
          question_id: q.id,
          selected_option: selectedOpt,
          elapsed_seconds: questionElapsed,
        },
        { headers: { Authorization: `Bearer ${candToken}` } }
      );

      const updatedQuestions = examState.questions.map((item: any, idx: number) =>
        idx === currentIdx ? { ...item, locked: true, selected_option: selectedOpt } : item
      );
      setExamState({ ...examState, questions: updatedQuestions });
      setConfirmBanner(`Question ${currentIdx + 1} answer locked successfully!`);
      setTimeout(() => setConfirmBanner(''), 2500);

      // Automatically move to next unanswered question
      const nextUnanswered = updatedQuestions.findIndex((item: any, idx: number) => idx > currentIdx && !item.locked);
      if (nextUnanswered >= 0) {
        setCurrentIdx(nextUnanswered);
      } else if (currentIdx + 1 < updatedQuestions.length) {
        setCurrentIdx(currentIdx + 1);
      }
    } catch (err: any) {
      alert(err.response?.data?.error || 'Could not submit answer.');
    } finally {
      setSubmittingAns(false);
    }
  };

  const handleFinalSubmit = async (auto = false) => {
    if (!examState) return;
    if (!auto && !confirm('Are you sure you want to submit your examination?')) return;
    try {
      const { data } = await axios.post(
        `${API_BASE}/api/exams/candidate/session/${examState.session.id}/submit`,
        { auto },
        { headers: { Authorization: `Bearer ${candToken}` } }
      );
      setResult(data.result);
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to submit examination.');
    }
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-slate-500">Loading examination...</div>;
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="card max-w-md w-full p-8 text-center">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
          <h1 className="font-bold text-lg text-slate-900">Cannot Access Examination</h1>
          <p className="text-sm text-slate-600 mt-2">{error}</p>
          <button onClick={() => navigate('/candidate/login')} className="btn-primary mt-6 w-full">
            Back to Candidate Portal
          </button>
        </div>
      </div>
    );
  }

  // Immediate Result Screen
  if (result) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="card max-w-xl w-full p-8">
          <div className="text-center mb-6">
            <Award className={`w-14 h-14 mx-auto mb-2 ${result.passed ? 'text-emerald-600' : 'text-rose-600'}`} />
            <h1 className="text-2xl font-bold text-slate-900">Examination Result</h1>
            <p className="text-sm text-slate-500 mt-1">{result.examination_name} · {result.candidate_name}</p>
            <div className="mt-3">
              <span className={`px-4 py-1.5 rounded-full text-sm font-bold ${result.passed ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                {result.passed ? 'PASS' : 'FAIL'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center mb-6">
            <div className="p-3 rounded-xl bg-slate-50"><div className="text-xs text-slate-500">Total Questions</div><div className="text-xl font-bold">{result.total_questions}</div></div>
            <div className="p-3 rounded-xl bg-emerald-50"><div className="text-xs text-emerald-700">Correct</div><div className="text-xl font-bold text-emerald-700">{result.correct_count}</div></div>
            <div className="p-3 rounded-xl bg-rose-50"><div className="text-xs text-rose-700">Incorrect</div><div className="text-xl font-bold text-rose-700">{result.incorrect_count}</div></div>
            <div className="p-3 rounded-xl bg-slate-50"><div className="text-xs text-slate-500">Unanswered</div><div className="text-xl font-bold">{result.unanswered_count}</div></div>
            <div className="p-3 rounded-xl bg-indigo-50"><div className="text-xs text-indigo-700">Marks Obtained</div><div className="text-xl font-bold text-indigo-700">{result.marks_obtained} / {result.total_marks}</div></div>
            <div className="p-3 rounded-xl bg-orange-50"><div className="text-xs text-orange-700">Percentage</div><div className="text-xl font-bold text-orange-700">{result.percentage}%</div></div>
          </div>

          <button onClick={() => navigate('/candidate/login')} className="btn-primary w-full">
            Return to Candidate Portal
          </button>
        </div>
      </div>
    );
  }

  const questions = examState.questions || [];
  const currentQ = questions[currentIdx];
  const answeredCount = questions.filter((q: any) => q.locked).length;
  const waitLeft = Math.max(0, 5 - questionElapsed);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar */}
      <header className="bg-slate-900 text-white px-4 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30">
        <div>
          <div className="font-bold text-sm sm:text-base">{examState.exam.name}</div>
          <div className="text-xs text-slate-400">
            Candidate: <strong>{examState.candidate.name}</strong> · Answered: {answeredCount} / {questions.length}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono font-bold text-sm ${remainingSec <= 120 ? 'bg-rose-600' : 'bg-indigo-600'}`}>
            <Clock className="w-4 h-4" /> {formatTime(remainingSec)}
          </div>
          <button onClick={() => handleFinalSubmit(false)} className="btn-primary bg-emerald-600 hover:bg-emerald-700 text-xs">
            <Send className="w-4 h-4" /> Submit Test
          </button>
        </div>
      </header>

      {confirmBanner && (
        <div className="bg-emerald-600 text-white text-center py-2 text-xs font-semibold flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {confirmBanner}
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Question Area */}
        <div className="lg:col-span-3 card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700">
                Question {currentIdx + 1} of {questions.length}
              </span>
              {currentQ.locked ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
                  <Lock className="w-3.5 h-3.5" /> Answer Permanently Locked ({currentQ.selected_option})
                </span>
              ) : (
                <span className="text-xs text-slate-500">
                  {waitLeft > 0 ? `Submit unlocks in ${waitLeft}s` : 'Ready to submit'}
                </span>
              )}
            </div>

            <h2 className="text-base sm:text-lg font-semibold text-slate-900 mb-5">{currentQ.question_text}</h2>

            <div className="space-y-3">
              {currentQ.options.map((opt: any) => {
                const isSelected = currentQ.locked ? currentQ.selected_option === opt.key : selectedOpt === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={currentQ.locked}
                    onClick={() => setSelectedOpt(opt.key)}
                    className={`w-full text-left p-4 rounded-xl border transition flex items-center gap-3 text-sm ${
                      isSelected
                        ? 'bg-indigo-50 border-indigo-500 font-semibold text-indigo-900'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    } ${currentQ.locked ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'}`}
                  >
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                      {opt.key}
                    </span>
                    <span>{opt.text}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="btn-secondary text-xs"
              >
                ← Previous
              </button>
              <button
                type="button"
                disabled={currentIdx === questions.length - 1}
                onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                className="btn-secondary text-xs"
              >
                Next →
              </button>
            </div>

            {!currentQ.locked && (
              <button
                type="button"
                disabled={!selectedOpt || waitLeft > 0 || submittingAns}
                onClick={handleLockAnswer}
                className="btn-primary"
              >
                <Lock className="w-4 h-4" />
                {submittingAns
                  ? 'Saving...'
                  : waitLeft > 0
                  ? `Wait ${waitLeft}s to Submit`
                  : 'Submit & Lock Answer'}
              </button>
            )}
          </div>
        </div>

        {/* Question Navigation Grid */}
        <div className="card p-5 h-fit">
          <h3 className="font-bold text-sm text-slate-900 mb-3">Question Navigator</h3>
          <div className="grid grid-cols-5 gap-2 mb-4">
            {questions.map((q: any, idx: number) => (
              <button
                key={q.id}
                onClick={() => setCurrentIdx(idx)}
                className={`h-9 rounded-lg text-xs font-bold transition ${
                  idx === currentIdx
                    ? 'bg-indigo-600 text-white ring-2 ring-indigo-300'
                    : q.locked
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
          <div className="text-xs text-slate-500 space-y-1">
            <div>Answered (Locked): <strong className="text-emerald-700">{answeredCount}</strong></div>
            <div>Unanswered: <strong className="text-slate-700">{questions.length - answeredCount}</strong></div>
          </div>
        </div>
      </main>
    </div>
  );
};
