import { FormEvent, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Send,
  Trash2,
  RotateCcw,
  ArrowLeft,
  CheckCircle2,
  Bell,
} from 'lucide-react';
import { GradeRecord, PlatformState, TabKey } from '../types';
import {
  formatArabicDate,
  getGradeLabel,
  getTodayDateString,
  getUniqueGroups,
} from '../utils/storage';

export interface DailyGradeBatchItem {
  studentId: string;
  score: number;
  notes?: string;
}

interface DailyGradesViewProps {
  state: PlatformState;
  onPublishBatch: (payload: {
    examName: string;
    maxScore: number;
    date: string;
    group: string;
    entries: DailyGradeBatchItem[];
    notifyStudents: boolean;
  }) => void;
  onNavigateTab: (tab: TabKey) => void;
  onDeleteBatch: (examName: string, date: string) => void;
}

export function DailyGradesView({
  state,
  onPublishBatch,
  onNavigateTab,
  onDeleteBatch,
}: DailyGradesViewProps) {
  const groups = useMemo(
    () => getUniqueGroups(state.accounts, state.groups),
    [state.accounts, state.groups]
  );
  const students = useMemo(
    () => state.accounts.filter((a) => a.role === 'student'),
    [state.accounts]
  );

  const [examName, setExamName] = useState('الاختبار اليومي');
  const [maxScore, setMaxScore] = useState('20');
  const [examDate, setExamDate] = useState(getTodayDateString());
  const [selectedGroup, setSelectedGroup] = useState<string>(groups[0] || 'الكل');
  const [notifyStudents, setNotifyStudents] = useState(true);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const filteredStudents = useMemo(() => {
    return students.filter(
      (s) => selectedGroup === 'الكل' || s.group === selectedGroup
    );
  }, [students, selectedGroup]);

  const maxScoreNum = Number(maxScore) > 0 ? Number(maxScore) : 100;

  // Live summary of entered scores for the visible group
  const entryStats = useMemo(() => {
    const validScores: number[] = [];
    let invalidCount = 0;

    filteredStudents.forEach((st) => {
      const raw = scores[st.id];
      if (raw === undefined || raw.trim() === '') return;
      const num = Number(raw);
      if (Number.isNaN(num) || num < 0 || num > maxScoreNum) {
        invalidCount += 1;
      } else {
        validScores.push(num);
      }
    });

    const avg =
      validScores.length > 0
        ? (validScores.reduce((a, b) => a + b, 0) / validScores.length).toFixed(1)
        : '—';
    const highest =
      validScores.length > 0 ? Math.max(...validScores) : '—';

    return {
      enteredCount: validScores.length,
      invalidCount,
      avg,
      highest,
    };
  }, [filteredStudents, scores, maxScoreNum]);

  // Group recently published exams by examName + date
  const publishedBatches = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        examName: string;
        date: string;
        maxScore: number;
        records: GradeRecord[];
        averagePct: number;
      }
    >();

    state.grades.forEach((g) => {
      const key = `${g.examName}__${g.date}`;
      const existing = map.get(key);
      if (existing) {
        existing.records.push(g);
      } else {
        map.set(key, {
          key,
          examName: g.examName,
          date: g.date,
          maxScore: g.maxScore,
          records: [g],
          averagePct: 0,
        });
      }
    });

    return Array.from(map.values())
      .map((batch) => {
        const sumPct = batch.records.reduce(
          (sum, r) => sum + (r.maxScore > 0 ? (r.score / r.maxScore) * 100 : 0),
          0
        );
        return {
          ...batch,
          averagePct:
            batch.records.length > 0
              ? Math.round((sumPct / batch.records.length) * 10) / 10
              : 0,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.grades]);

  const handleLoadBatch = (batch: {
    examName: string;
    date: string;
    maxScore: number;
    records: GradeRecord[];
  }) => {
    setExamName(batch.examName);
    setExamDate(batch.date);
    setMaxScore(String(batch.maxScore));
    const nextScores: Record<string, string> = {};
    const nextNotes: Record<string, string> = {};
    batch.records.forEach((r) => {
      nextScores[r.studentId] = String(r.score);
      if (r.notes) nextNotes[r.studentId] = r.notes;
    });
    setScores(nextScores);
    setNotes(nextNotes);
    setSelectedGroup('الكل');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFillFullScore = () => {
    const filled: Record<string, string> = { ...scores };
    filteredStudents.forEach((st) => {
      if (!filled[st.id] || filled[st.id].trim() === '') {
        filled[st.id] = String(maxScoreNum);
      }
    });
    setScores(filled);
  };

  const handleClearDraft = () => {
    setScores({});
    setNotes({});
    setError('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = examName.trim();
    if (!cleanName) {
      setError('يرجى إدخال عنوان الامتحان اليومي قبل النشر.');
      return;
    }
    const maxNum = Number(maxScore);
    if (Number.isNaN(maxNum) || maxNum <= 0) {
      setError('يرجى إدخال درجة عظمى صحيحة أكبر من صفر.');
      return;
    }

    const entries: DailyGradeBatchItem[] = [];
    for (const st of filteredStudents) {
      const raw = scores[st.id];
      if (raw === undefined || raw.trim() === '') continue;
      const num = Number(raw);
      if (Number.isNaN(num) || num < 0 || num > maxNum) {
        setError(
          `الدرجة المدخلة للطالب (${st.name}) غير صالحة. يجب أن تكون بين 0 و ${maxNum}.`
        );
        return;
      }
      entries.push({
        studentId: st.id,
        score: num,
        notes: notes[st.id]?.trim() || undefined,
      });
    }

    if (entries.length === 0) {
      setError('أدخل درجة طالب واحد على الأقل قبل الضغط على زر النشر.');
      return;
    }

    setError('');
    onPublishBatch({
      examName: cleanName,
      maxScore: maxNum,
      date: examDate,
      group: selectedGroup,
      entries,
      notifyStudents,
    });
    setScores({});
    setNotes({});
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <FileSpreadsheet className="w-6 h-6 text-[#E5B338]" aria-hidden="true" />
            <span>نشر درجات الامتحانات اليومية</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#8E9BB0] mt-1">
            أدخل درجات المجموعة كاملة في شاشة واحدة وانشرها فوراً للطلبة ولوحة الشرف وسجل الأستاذ.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('grades')}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#CBD5E1] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>عرض سجل الدرجات الكامل</span>
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Batch Configuration Form + Roster Entry */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <section className="bg-[#111726] border border-white/[0.08] rounded-xl p-5 space-y-4">
          {error && (
            <div
              className="p-3.5 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#FCA5A5] text-sm font-semibold"
              role="alert"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-5">
              <label
                htmlFor="daily-exam-name"
                className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
              >
                عنوان الامتحان اليومي
              </label>
              <input
                id="daily-exam-name"
                type="text"
                value={examName}
                onChange={(e) => setExamName(e.target.value)}
                placeholder="مثال: الاختبار اليومي - الفصل الثاني"
                className="w-full px-3.5 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338]"
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="daily-exam-date"
                className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
              >
                تاريخ الامتحان
              </label>
              <input
                id="daily-exam-date"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg font-mono-num focus:outline-none focus:border-[#E5B338]"
              />
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="daily-max-score"
                className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
              >
                الدرجة العظمى (من كم؟)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="daily-max-score"
                  type="number"
                  min="1"
                  max="1000"
                  value={maxScore}
                  onChange={(e) => setMaxScore(e.target.value)}
                  className="w-24 px-3 py-2 text-sm font-bold bg-[#0B101B] border border-white/[0.08] text-[#E5B338] rounded-lg font-mono-num focus:outline-none focus:border-[#E5B338]"
                />
                <div className="flex items-center gap-1 flex-wrap">
                  {['10', '20', '50', '100'].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setMaxScore(val)}
                      className={`px-2.5 py-2 text-xs font-bold rounded-md border transition-colors font-mono-num cursor-pointer ${
                        maxScore === val
                          ? 'bg-[#E5B338] text-black border-[#E5B338]'
                          : 'bg-[#0B101B] text-[#8E9BB0] border-white/[0.08] hover:text-white hover:border-white/[0.2]'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#0B101B] border border-white/[0.06] rounded-lg overflow-x-auto">
              {[...groups, 'الكل'].map((group) => {
                const active = selectedGroup === group;
                return (
                  <button
                    key={group}
                    type="button"
                    onClick={() => setSelectedGroup(group)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1C263D] text-[#E5B338]'
                        : 'text-[#8E9BB0] hover:text-white'
                    }`}
                  >
                    {group === 'الكل' ? 'جميع المجموعات' : group}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleFillFullScore}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#E5B338] bg-[#E5B338]/10 hover:bg-[#E5B338]/20 border border-[#E5B338]/30 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>تعبئة الفارغ بالدرجة الكاملة ({maxScoreNum})</span>
              </button>
              <button
                type="button"
                onClick={handleClearDraft}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#8E9BB0] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>تفريغ الحقول</span>
              </button>
            </div>
          </div>
        </section>

        {/* Fast Batch Entry Table */}
        <section className="bg-[#111726] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="px-5 py-3 bg-black/20 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center flex-wrap gap-4 text-[#8E9BB0] font-mono-num">
              <span>
                تم الإدخال:{' '}
                <strong className="text-white">
                  {entryStats.enteredCount} / {filteredStudents.length}
                </strong>
              </span>
              <span>
                متوسط المدخل:{' '}
                <strong className="text-[#E5B338]">
                  {entryStats.avg === '—' ? '—' : `${entryStats.avg} / ${maxScoreNum}`}
                </strong>
              </span>
              <span>
                أعلى درجة:{' '}
                <strong className="text-[#34D399]">{entryStats.highest}</strong>
              </span>
              {entryStats.invalidCount > 0 && (
                <span className="text-[#EF4444] font-bold">
                  يوجد ({entryStats.invalidCount}) إدخال خارج النطاق
                </span>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-[#0C121E] border-b border-white/[0.08] text-[11px] font-bold text-[#8E9BB0]">
                  <th className="py-3 px-5">اسم الطالب</th>
                  <th className="py-3 px-4">المجموعة</th>
                  <th className="py-3 px-4">الدرجة (من {maxScoreNum})</th>
                  <th className="py-3 px-4">التقدير الفوري</th>
                  <th className="py-3 px-4">ملاحظة سريعة (اختياري)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-sm">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-[#8E9BB0]">
                      لا يوجد طلاب في هذه المجموعة حالياً.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((st) => {
                    const rawVal = scores[st.id] ?? '';
                    const hasVal = rawVal.trim() !== '';
                    const numVal = Number(rawVal);
                    const isInvalid =
                      hasVal &&
                      (Number.isNaN(numVal) || numVal < 0 || numVal > maxScoreNum);
                    const pct =
                      hasVal && !isInvalid && maxScoreNum > 0
                        ? Math.round((numVal / maxScoreNum) * 100)
                        : null;
                    const gradeMeta = pct !== null ? getGradeLabel(pct) : null;

                    return (
                      <tr
                        key={st.id}
                        className={
                          isInvalid
                            ? 'bg-[#EF4444]/[0.06]'
                            : hasVal
                            ? 'bg-[#34D399]/[0.04]'
                            : 'hover:bg-[#151D30]/70'
                        }
                      >
                        <td className="py-3 px-5">
                          <div className="font-bold text-white">{st.name}</div>
                          <div className="text-[11px] text-[#8E9BB0] font-mono-num">
                            {st.code}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#CBD5E1] text-xs whitespace-nowrap">
                          {st.group || '—'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              step="0.5"
                              min="0"
                              max={maxScoreNum}
                              value={rawVal}
                              onChange={(e) =>
                                setScores((prev) => ({
                                  ...prev,
                                  [st.id]: e.target.value,
                                }))
                              }
                              placeholder="—"
                              aria-label={`درجة ${st.name}`}
                              className={`w-24 px-3 py-1.5 text-sm font-bold text-center border rounded-lg font-mono-num focus:outline-none ${
                                isInvalid
                                  ? 'bg-[#EF4444]/10 border-[#EF4444] text-[#FCA5A5]'
                                  : 'bg-[#0B101B] border-white/[0.1] text-[#E5B338] focus:border-[#E5B338]'
                              }`}
                            />
                            <span className="text-xs text-[#4B5A75] font-mono-num">
                              / {maxScoreNum}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {isInvalid ? (
                            <span className="text-xs font-bold text-[#EF4444]">
                              خارج النطاق (0-{maxScoreNum})
                            </span>
                          ) : gradeMeta ? (
                            <span
                              className={`text-xs font-bold font-mono-num ${gradeMeta.colorClass}`}
                            >
                              {gradeMeta.label} ({pct}%)
                            </span>
                          ) : (
                            <span className="text-xs text-[#4B5A75]">لم تُدخل</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={notes[st.id] ?? ''}
                            onChange={(e) =>
                              setNotes((prev) => ({
                                ...prev,
                                [st.id]: e.target.value,
                              }))
                            }
                            placeholder="ملاحظة للطالب أو ولي الأمر..."
                            className="w-full min-w-[200px] px-3 py-1.5 text-xs bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338]"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="p-4 sm:p-5 bg-[#0C121E] border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#E2E8F0] cursor-pointer">
              <input
                type="checkbox"
                checked={notifyStudents}
                onChange={(e) => setNotifyStudents(e.target.checked)}
                className="w-4 h-4 accent-[#E5B338] rounded"
              />
              <Bell className="w-4 h-4 text-[#E5B338]" aria-hidden="true" />
              <span>إرسال تبليغ تلقائي للطلبة بنشر نتائج الامتحان</span>
            </label>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>نشر الدرجات ({entryStats.enteredCount})</span>
            </button>
          </div>
        </section>
      </form>

      {/* Previously Published Exam Batches */}
      <section className="bg-[#111726] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-black/20 border-b border-white/[0.08]">
          <h2 className="text-base font-extrabold text-white">
            الامتحانات المنشورة سابقاً ({publishedBatches.length})
          </h2>
          <p className="text-xs text-[#8E9BB0] mt-0.5">
            اضغط «تحميل للتعديل» لإعادة فتح درجات أي امتحان وتحديثها بسرعة.
          </p>
        </div>

        <div className="divide-y divide-white/[0.05]">
          {publishedBatches.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#8E9BB0]">
              لم يتم نشر أي امتحانات بعد.
            </p>
          ) : (
            publishedBatches.map((batch) => (
              <div
                key={batch.key}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#151D30]/70 transition-colors"
              >
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                    {batch.examName}
                  </h3>
                  <div className="mt-1 flex items-center flex-wrap gap-2 text-xs text-[#8E9BB0] font-mono-num">
                    <span>{formatArabicDate(batch.date)}</span>
                    <span aria-hidden="true">·</span>
                    <span>عدد الطلبة: {batch.records.length}</span>
                    <span aria-hidden="true">·</span>
                    <span>من {batch.maxScore}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-bold text-[#E5B338]">
                      المتوسط: {batch.averagePct}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleLoadBatch(batch)}
                    className="px-3.5 py-1.5 text-xs font-bold text-[#E2E8F0] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    تحميل للتعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteBatch(batch.examName, batch.date)}
                    className="p-1.5 text-[#8E9BB0] hover:text-[#EF4444] hover:bg-[#EF4444]/10 rounded-lg transition-colors cursor-pointer"
                    title="حذف دفعة الامتحان بالكامل"
                    aria-label={`حذف ${batch.examName}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
