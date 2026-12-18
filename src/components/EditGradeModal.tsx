import { FormEvent, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { GradeRecord } from '../types';

interface EditGradeModalProps {
  grade: GradeRecord | null;
  studentName: string;
  onSave: (updated: GradeRecord) => void;
  onCancel: () => void;
}

export function EditGradeModal({
  grade,
  studentName,
  onSave,
  onCancel,
}: EditGradeModalProps) {
  const [examName, setExamName] = useState('');
  const [score, setScore] = useState('');
  const [maxScore, setMaxScore] = useState('100');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!grade) return;
    setExamName(grade.examName);
    setScore(String(grade.score));
    setMaxScore(String(grade.maxScore));
    setDate(grade.date);
    setNotes(grade.notes || '');
    setError('');
  }, [grade]);

  if (!grade) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numScore = Number(score);
    const numMax = Number(maxScore);

    if (!examName.trim()) {
      setError('يرجى إدخال اسم الامتحان.');
      return;
    }
    if (Number.isNaN(numMax) || numMax <= 0) {
      setError('يجب أن تكون الدرجة العظمى أكبر من صفر.');
      return;
    }
    if (Number.isNaN(numScore) || numScore < 0 || numScore > numMax) {
      setError(`يجب أن تكون الدرجة بين 0 و ${numMax}.`);
      return;
    }

    onSave({
      ...grade,
      examName: examName.trim(),
      score: numScore,
      maxScore: numMax,
      date,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-grade-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-lg bg-[#111726] rounded-xl border border-white/[0.12] shadow-2xl p-6 animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <h3 id="edit-grade-title" className="text-base font-extrabold text-white">
              تعديل درجة الطالب
            </h3>
            <p className="text-xs text-[#E5B338] mt-0.5">{studentName}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 text-[#8E9BB0] hover:text-white rounded transition-colors cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/25 text-red-200 text-xs font-semibold">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
              اسم الامتحان
            </label>
            <input
              type="text"
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-md focus:outline-none focus:border-[#E5B338]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                الدرجة
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={score}
                onChange={(e) => setScore(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] text-white font-mono-num rounded-md focus:outline-none focus:border-[#E5B338]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                من
              </label>
              <input
                type="number"
                min="1"
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] text-white font-mono-num rounded-md focus:outline-none focus:border-[#E5B338]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                التاريخ
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-2.5 py-2.5 text-xs bg-[#0B101B] border border-white/[0.08] text-white font-mono-num rounded-md focus:outline-none focus:border-[#E5B338]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
              ملاحظات (اختياري)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: تحسّن واضح في حل المسائل"
              className="w-full px-3.5 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-md focus:outline-none focus:border-[#E5B338]"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-bold text-[#F1F5F9] bg-[#192338] hover:bg-[#1C263D] border border-white/[0.08] rounded-md transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:from-[#F0C454] hover:to-[#D6A329] rounded-md transition-colors cursor-pointer"
            >
              حفظ التعديلات
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
