import React, { useEffect, useState } from 'react';
import { Plus, Upload, Trash2, Search, X } from 'lucide-react';
import api from '../../api/client';
import { AdminShell } from './AdminShell';

const QUESTION_TYPES = [
  { value: 'mcq', label: 'Multiple Choice (MCQ)' },
  { value: 'multiple_select', label: 'Multiple Select' },
  { value: 'true_false', label: 'True / False' },
  { value: 'fill_blank', label: 'Fill in the Blanks' },
  { value: 'short_answer', label: 'Short Answer' },
  { value: 'long_answer', label: 'Long Answer / Descriptive' },
  { value: 'coding', label: 'Coding Question' },
  { value: 'image_based', label: 'Image-Based Question' },
  { value: 'paragraph_based', label: 'Paragraph-Based Question' },
];

export const AdminQuestionBank: React.FC = () => {
  const [questions, setQuestions] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [msg, setMsg] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    question_type: 'mcq',
    correct_answer: '',
    marks: 2,
    negative_marks: 0,
    difficulty: 'medium',
    category: 'General',
    explanation: '',
  });
  const [options, setOptions] = useState([
    { option_label: 'A', option_text: '', is_correct: true },
    { option_label: 'B', option_text: '', is_correct: false },
    { option_label: 'C', option_text: '', is_correct: false },
    { option_label: 'D', option_text: '', is_correct: false },
  ]);

  const loadQuestions = async () => {
    const { data } = await api.get('/questions', { params: { search, question_type: typeFilter || undefined } });
    setQuestions(data.questions || []);
  };

  useEffect(() => {
    loadQuestions();
  }, [search, typeFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, String(v)));
    if (['mcq', 'multiple_select', 'true_false', 'image_based'].includes(form.question_type)) {
      const validOpts = options.filter((o) => o.option_text.trim() !== '');
      fd.append('options', JSON.stringify(validOpts));
    }
    if (imageFile) fd.append('image', imageFile);

    await api.post('/questions', fd);
    setShowModal(false);
    setMsg('Question added to bank.');
    setForm({ ...form, title: '', description: '', correct_answer: '', explanation: '' });
    setImageFile(null);
    loadQuestions();
  };

  const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    const { data } = await api.post('/questions/bulk-upload', fd);
    setMsg(data.message);
    loadQuestions();
    e.target.value = '';
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this question?')) return;
    await api.delete(`/questions/${id}`);
    loadQuestions();
  };

  return (
    <AdminShell title="Question Bank Management">
      {msg && (
        <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="card p-4 mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3 flex-1">
          <div className="relative flex items-center flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input className="input pl-10" placeholder="Search questions..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="input w-52" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">All Question Types</option>
            {QUESTION_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="flex gap-2">
          <label className="btn-secondary cursor-pointer">
            <Upload className="w-4 h-4" /> Bulk Excel/CSV
            <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleBulkUpload} />
          </label>
          <button onClick={() => setShowModal(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Add Question
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {questions.map((q) => (
          <div key={q.id} className="card p-5 flex justify-between gap-4">
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-semibold uppercase">{q.question_type}</span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-xs">{q.category}</span>
                <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 text-xs">{q.difficulty}</span>
                <span className="text-xs text-slate-500 font-medium">Marks: +{q.marks} / -{q.negative_marks}</span>
              </div>
              <h3 className="font-semibold text-slate-900">{q.title}</h3>
              <p className="text-sm text-slate-600 mt-1">{q.description}</p>
              {q.options?.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-3">
                  {q.options.map((o: any) => (
                    <div key={o.id} className={`text-xs px-3 py-1.5 rounded border ${o.is_correct ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-medium' : 'bg-slate-50 border-slate-200'}`}>
                      <strong>{o.option_label}.</strong> {o.option_text}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button onClick={() => handleDelete(q.id)} className="text-rose-600 hover:bg-rose-50 p-2 rounded h-fit">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">Create Question</h2>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Question Type</label>
                  <select className="input" value={form.question_type} onChange={(e) => setForm({ ...form, question_type: e.target.value })}>
                    {QUESTION_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Category</label>
                  <input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">Question Title</label>
                <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </div>
              <div>
                <label className="label">Question Description / Prompt</label>
                <textarea className="input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="label">Marks</label>
                  <input type="number" step="0.5" className="input" value={form.marks} onChange={(e) => setForm({ ...form, marks: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="label">Negative Marks</label>
                  <input type="number" step="0.25" className="input" value={form.negative_marks} onChange={(e) => setForm({ ...form, negative_marks: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="label">Difficulty</label>
                  <select className="input" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
              </div>

              {['mcq', 'multiple_select', 'true_false', 'image_based'].includes(form.question_type) ? (
                <div className="space-y-2 pt-2">
                  <label className="label">Answer Options (check correct answer(s))</label>
                  {options.map((opt, idx) => (
                    <div key={opt.option_label} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={opt.is_correct}
                        onChange={(e) => {
                          const next = [...options];
                          next[idx].is_correct = e.target.checked;
                          setOptions(next);
                        }}
                      />
                      <span className="font-bold text-xs w-5">{opt.option_label}.</span>
                      <input
                        className="input"
                        placeholder={`Option ${opt.option_label}`}
                        value={opt.option_text}
                        onChange={(e) => {
                          const next = [...options];
                          next[idx].option_text = e.target.value;
                          setOptions(next);
                        }}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div>
                  <label className="label">Correct / Reference Answer</label>
                  <textarea className="input" rows={2} value={form.correct_answer} onChange={(e) => setForm({ ...form, correct_answer: e.target.value })} />
                </div>
              )}

              <div>
                <label className="label">Optional Question Image</label>
                <input type="file" accept="image/*" className="input" onChange={(e) => setImageFile(e.target.files?.[0] || null)} />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Save Question</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
};
