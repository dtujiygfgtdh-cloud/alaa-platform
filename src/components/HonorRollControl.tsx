import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Eye,
  EyeOff,
  Medal,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  HonorRollConfig,
  HonorRollEntry,
  StudentSummary,
  UserAccount,
} from '../types';
import { generateId } from '../utils/storage';

interface HonorRollControlProps {
  config?: HonorRollConfig;
  students: UserAccount[];
  summaries: StudentSummary[];
  groups: string[];
  onSaveHonorRoll: (nextConfig: HonorRollConfig) => void;
}

export const DEFAULT_HONOR_ROLL_CONFIG: HonorRollConfig = {
  mode: 'auto',
  visible: true,
  title: 'لوحة الشرف',
  subtitle: 'أعلى 4 طلاب تلقائياً حسب معدل درجات الامتحانات المسجلة',
  entries: [],
};

const RANK_LABELS = [
  'المركز الأول',
  'المركز الثاني',
  'المركز الثالث',
  'المركز الرابع',
  'المركز الخامس',
  'المركز السادس',
  'المركز السابع',
  'المركز الثامن',
];

export function HonorRollControl({
  config,
  students,
  summaries,
  groups,
  onSaveHonorRoll,
}: HonorRollControlProps) {
  const [draft, setDraft] = useState<HonorRollConfig>(() => ({
    ...DEFAULT_HONOR_ROLL_CONFIG,
    ...(config || {}),
    entries: config?.entries ? [...config.entries] : [],
  }));

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [entryName, setEntryName] = useState('');
  const [entryGroup, setEntryGroup] = useState(groups[0] || '');
  const [entryScoreLabel, setEntryScoreLabel] = useState('');
  const [entryNote, setEntryNote] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setDraft({
      ...DEFAULT_HONOR_ROLL_CONFIG,
      ...(config || {}),
      entries: config?.entries ? [...config.entries] : [],
    });
  }, [config]);

  useEffect(() => {
    if (groups.length > 0 && !entryGroup) {
      setEntryGroup(groups[0]);
    }
  }, [groups, entryGroup]);

  const handleSelectStudent = (studentId: string) => {
    setSelectedStudentId(studentId);
    if (!studentId) return;
    const st = students.find((s) => s.id === studentId);
    if (!st) return;
    const summary = summaries.find((s) => s.student.id === st.id);
    setEntryName(st.name);
    setEntryGroup(st.group || groups[0] || '');
    setEntryScoreLabel(
      summary && summary.examCount > 0 ? `${summary.average.toFixed(1)}%` : ''
    );
    setFormError('');
  };

  const handleAddEntry = (e: FormEvent) => {
    e.preventDefault();
    if (!entryName.trim()) {
      setFormError('يرجى إدخال اسم الطالب لإضافته إلى لوحة الشرف.');
      return;
    }
    const newEntry: HonorRollEntry = {
      id: generateId('hr'),
      name: entryName.trim(),
      group: entryGroup.trim() || 'عام',
      scoreLabel: entryScoreLabel.trim() || 'متميز',
      ...(selectedStudentId ? { studentId: selectedStudentId } : {}),
      ...(entryNote.trim() ? { note: entryNote.trim() } : {}),
    };
    const nextDraft: HonorRollConfig = {
      ...draft,
      mode: 'manual',
      entries: [...draft.entries, newEntry],
    };
    setDraft(nextDraft);
    onSaveHonorRoll(nextDraft);

    setSelectedStudentId('');
    setEntryName('');
    setEntryScoreLabel('');
    setEntryNote('');
    setFormError('');
  };

  const handleImportTopFour = () => {
    const autoTop = [...summaries]
      .filter((s) => s.examCount > 0)
      .sort((a, b) => b.average - a.average || b.highestScore - a.highestScore)
      .slice(0, 4);

    if (autoTop.length === 0) {
      setFormError('لا توجد درجات مسجلة حالياً لاستيراد أعلى الطلاب منها.');
      return;
    }

    const imported: HonorRollEntry[] = autoTop.map((item) => ({
      id: generateId('hr'),
      studentId: item.student.id,
      name: item.student.name,
      group: item.student.group || 'عام',
      scoreLabel: `${item.average.toFixed(1)}%`,
      note: `${item.examCount} امتحانات`,
    }));

    const nextDraft: HonorRollConfig = {
      ...draft,
      mode: 'manual',
      entries: imported,
    };
    setDraft(nextDraft);
    onSaveHonorRoll(nextDraft);
    setFormError('');
  };

  const handleUpdateEntryField = (
    id: string,
    field: keyof HonorRollEntry,
    value: string
  ) => {
    setDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) =>
        entry.id === id ? { ...entry, [field]: value } : entry
      ),
    }));
  };

  const handleMoveEntry = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.entries.length) return;
    const nextEntries = [...draft.entries];
    const [moved] = nextEntries.splice(index, 1);
    nextEntries.splice(target, 0, moved);
    const nextDraft = { ...draft, entries: nextEntries };
    setDraft(nextDraft);
    onSaveHonorRoll(nextDraft);
  };

  const handleDeleteEntry = (id: string) => {
    const nextDraft = {
      ...draft,
      entries: draft.entries.filter((e) => e.id !== id),
    };
    setDraft(nextDraft);
    onSaveHonorRoll(nextDraft);
  };

  const handleClearEntries = () => {
    const nextDraft = {
      ...draft,
      entries: [],
    };
    setDraft(nextDraft);
    onSaveHonorRoll(nextDraft);
  };

  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault();
    onSaveHonorRoll({
      ...draft,
      title: draft.title.trim() || 'لوحة الشرف',
      subtitle:
        draft.subtitle.trim() ||
        (draft.mode === 'auto'
          ? 'أعلى 4 طلاب تلقائياً حسب معدل درجات الامتحانات المسجلة'
          : 'قائمة الطلبة المتميزين المختارة من الإدارة'),
    });
  };

  return (
    <div className="space-y-4">
      {/* Main Controls: Visibility, Mode & Titles */}
      <section className="bg-[#111726] border border-white/[0.08] rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#E5B338]" aria-hidden="true" />
              <span>التحكم الكامل بلوحة الشرف</span>
            </h2>
            <p className="text-xs text-[#8E9BB0] mt-1">
              تحكم بإظهار أو إخفاء لوحة الشرف، واختيار العرض التلقائي أو إضافة وترتيب أسماء المتميزين يدوياً.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = { ...draft, visible: !draft.visible };
              setDraft(next);
              onSaveHonorRoll(next);
            }}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              draft.visible
                ? 'bg-[#34D399]/10 text-[#34D399] border-[#34D399]/30 hover:bg-[#34D399]/20'
                : 'bg-white/[0.05] text-[#8E9BB0] border-white/[0.1] hover:bg-white/[0.1] hover:text-white'
            }`}
          >
            {draft.visible ? (
              <>
                <Eye className="w-4 h-4" aria-hidden="true" />
                <span>ظاهرة في الرئيسية</span>
              </>
            ) : (
              <>
                <EyeOff className="w-4 h-4" aria-hidden="true" />
                <span>مخفية من الرئيسية</span>
              </>
            )}
          </button>
        </div>

        <form onSubmit={handleSaveSettings} className="mt-5 space-y-4">
          {/* Mode selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                const next: HonorRollConfig = {
                  ...draft,
                  mode: 'auto',
                  subtitle:
                    draft.subtitle === 'قائمة الطلبة المتميزين المختارة من الإدارة'
                      ? 'أعلى 4 طلاب تلقائياً حسب معدل درجات الامتحانات المسجلة'
                      : draft.subtitle,
                };
                setDraft(next);
                onSaveHonorRoll(next);
              }}
              className={`p-4 rounded-xl border text-right transition-colors cursor-pointer ${
                draft.mode === 'auto'
                  ? 'bg-[#E5B338]/10 border-[#E5B338]/50'
                  : 'bg-[#0B101B] border-white/[0.08] hover:border-white/[0.18]'
              }`}
            >
              <p
                className={`text-sm font-extrabold ${
                  draft.mode === 'auto' ? 'text-[#E5B338]' : 'text-white'
                }`}
              >
                وضع تلقائي (حسب المعدل)
              </p>
              <p className="text-xs text-[#8E9BB0] mt-1">
                تُعرض أعلى 4 معدلات للطلاب تلقائياً من سجل الدرجات.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                const next: HonorRollConfig = {
                  ...draft,
                  mode: 'manual',
                  subtitle:
                    draft.subtitle ===
                    'أعلى 4 طلاب تلقائياً حسب معدل درجات الامتحانات المسجلة'
                      ? 'قائمة الطلبة المتميزين المختارة من الإدارة'
                      : draft.subtitle,
                };
                setDraft(next);
                onSaveHonorRoll(next);
              }}
              className={`p-4 rounded-xl border text-right transition-colors cursor-pointer ${
                draft.mode === 'manual'
                  ? 'bg-[#E5B338]/10 border-[#E5B338]/50'
                  : 'bg-[#0B101B] border-white/[0.08] hover:border-white/[0.18]'
              }`}
            >
              <p
                className={`text-sm font-extrabold ${
                  draft.mode === 'manual' ? 'text-[#E5B338]' : 'text-white'
                }`}
              >
                وضع يدوي (تحكم كامل)
              </p>
              <p className="text-xs text-[#8E9BB0] mt-1">
                أضف وعدّل ورتّب واحذف أي اسم في لوحة الشرف كما تشاء.
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="honor-title"
                className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
              >
                عنوان القسم
              </label>
              <input
                id="honor-title"
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg focus:outline-none focus:border-[#E5B338]"
              />
            </div>

            <div>
              <label
                htmlFor="honor-subtitle"
                className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
              >
                الوصف الفرعي
              </label>
              <input
                id="honor-subtitle"
                type="text"
                value={draft.subtitle}
                onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg focus:outline-none focus:border-[#E5B338]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all cursor-pointer"
            >
              حفظ إعدادات لوحة الشرف
            </button>
          </div>
        </form>
      </section>

      {/* Manual Entries Editor */}
      <section className="bg-[#111726] border border-white/[0.08] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div>
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#E5B338]" aria-hidden="true" />
              <span>إدارة أسماء ومراكز لوحة الشرف (الوضع اليدوي)</span>
            </h3>
            <p className="text-xs text-[#8E9BB0] mt-0.5">
              إضافة أي اسم أدناه تفعل الوضع اليدوي وتنشر التحديث فوراً على جميع الأجهزة.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleImportTopFour}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#E5B338] bg-[#E5B338]/10 hover:bg-[#E5B338]/20 border border-[#E5B338]/30 rounded-lg transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>استيراد أعلى 4 تلقائياً</span>
            </button>
            {draft.entries.length > 0 && (
              <button
                type="button"
                onClick={handleClearEntries}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#EF4444] bg-[#EF4444]/10 hover:bg-[#EF4444]/20 border border-[#EF4444]/25 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>مسح القائمة</span>
              </button>
            )}
          </div>
        </div>

        {formError && (
          <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#FCA5A5] text-xs font-semibold">
            {formError}
          </div>
        )}

        <form
          onSubmit={handleAddEntry}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end p-4 rounded-xl bg-[#0B101B] border border-white/[0.08]"
        >
          {students.length > 0 && (
            <div className="lg:col-span-5">
              <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                اختيار سريع من الطلاب المسجلين (اختياري)
              </label>
              <select
                value={selectedStudentId}
                onChange={(e) => handleSelectStudent(e.target.value)}
                className="w-full sm:w-80 px-3 py-2 text-sm bg-[#111726] border border-white/[0.08] text-white rounded-lg focus:outline-none focus:border-[#E5B338] cursor-pointer"
              >
                <option value="">— كتابة اسم يدوياً —</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.group})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="lg:col-span-2">
            <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
              الاسم الكامل
            </label>
            <input
              type="text"
              value={entryName}
              onChange={(e) => setEntryName(e.target.value)}
              placeholder="مثال: فاطمة الزهراء محمد"
              className="w-full px-3 py-2 text-sm bg-[#111726] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
              المجموعة / المعهد
            </label>
            <input
              type="text"
              list="honor-groups-list"
              value={entryGroup}
              onChange={(e) => setEntryGroup(e.target.value)}
              placeholder="معهد النخبة"
              className="w-full px-3 py-2 text-sm bg-[#111726] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338]"
            />
            <datalist id="honor-groups-list">
              {groups.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
              المعدل أو الدرجة
            </label>
            <input
              type="text"
              value={entryScoreLabel}
              onChange={(e) => setEntryScoreLabel(e.target.value)}
              placeholder="99.5%"
              className="w-full px-3 py-2 text-sm bg-[#111726] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg font-mono-num focus:outline-none focus:border-[#E5B338]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
              ملاحظة (اختياري)
            </label>
            <input
              type="text"
              value={entryNote}
              onChange={(e) => setEntryNote(e.target.value)}
              placeholder="الأول على المعهد"
              className="w-full px-3 py-2 text-sm bg-[#111726] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>إضافة إلى لوحة الشرف</span>
            </button>
          </div>
        </form>

        {/* Ordered List of Manual Entries */}
        {draft.entries.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#8E9BB0] border border-dashed border-white/[0.1] rounded-xl">
            لا توجد أسماء مضافة يدوياً حالياً. أضف اسماً أعلاه أو استخدم «استيراد أعلى 4 تلقائياً».
          </div>
        ) : (
          <div className="space-y-2.5">
            {draft.entries.map((entry, idx) => {
              const RankIcon = idx === 0 ? Trophy : idx === 1 ? Award : Medal;
              return (
                <div
                  key={entry.id}
                  className={`p-3.5 rounded-xl border grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center ${
                    idx === 0
                      ? 'bg-[#E5B338]/[0.06] border-[#E5B338]/35'
                      : 'bg-[#0B101B] border-white/[0.08]'
                  }`}
                >
                  <div className="lg:col-span-2 flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-[#E5B338] text-black'
                          : idx === 1
                          ? 'bg-[#60A5FA]/20 text-[#60A5FA]'
                          : 'bg-white/[0.08] text-[#8E9BB0]'
                      }`}
                    >
                      <RankIcon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <span
                      className={`text-xs font-extrabold ${
                        idx === 0 ? 'text-[#E5B338]' : 'text-[#8E9BB0]'
                      }`}
                    >
                      {RANK_LABELS[idx] || `المركز ${idx + 1}`}
                    </span>
                  </div>

                  <input
                    type="text"
                    value={entry.name}
                    onChange={(e) =>
                      handleUpdateEntryField(entry.id, 'name', e.target.value)
                    }
                    aria-label="اسم الطالب"
                    className="lg:col-span-3 px-3 py-2 text-sm font-bold text-white bg-[#111726] border border-white/[0.08] rounded-lg focus:outline-none focus:border-[#E5B338]"
                  />

                  <input
                    type="text"
                    value={entry.group}
                    onChange={(e) =>
                      handleUpdateEntryField(entry.id, 'group', e.target.value)
                    }
                    aria-label="المجموعة"
                    className="lg:col-span-2 px-3 py-2 text-xs text-[#E2E8F0] bg-[#111726] border border-white/[0.08] rounded-lg focus:outline-none focus:border-[#E5B338]"
                  />

                  <input
                    type="text"
                    value={entry.scoreLabel}
                    onChange={(e) =>
                      handleUpdateEntryField(entry.id, 'scoreLabel', e.target.value)
                    }
                    aria-label="المعدل أو الدرجة"
                    className="lg:col-span-1 px-2.5 py-2 text-xs font-extrabold text-[#E5B338] bg-[#111726] border border-white/[0.08] rounded-lg font-mono-num focus:outline-none focus:border-[#E5B338]"
                  />

                  <input
                    type="text"
                    value={entry.note || ''}
                    onChange={(e) =>
                      handleUpdateEntryField(entry.id, 'note', e.target.value)
                    }
                    placeholder="ملاحظة..."
                    aria-label="ملاحظة التميز"
                    className="lg:col-span-2 px-3 py-2 text-xs text-[#8E9BB0] bg-[#111726] border border-white/[0.08] rounded-lg focus:outline-none focus:border-[#E5B338]"
                  />

                  <div className="lg:col-span-2 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveEntry(idx, -1)}
                      className="p-1.5 rounded-md text-[#8E9BB0] hover:text-white hover:bg-white/[0.08] disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                      title="رفع المركز"
                      aria-label="رفع المركز"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === draft.entries.length - 1}
                      onClick={() => handleMoveEntry(idx, 1)}
                      className="p-1.5 rounded-md text-[#8E9BB0] hover:text-white hover:bg-white/[0.08] disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                      title="خفض المركز"
                      aria-label="خفض المركز"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(entry.id)}
                      className="p-1.5 rounded-md text-[#8E9BB0] hover:text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                      title="حذف من لوحة الشرف"
                      aria-label="حذف من لوحة الشرف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => onSaveHonorRoll(draft)}
                className="px-5 py-2.5 text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all cursor-pointer"
              >
                حفظ تعديلات الأسماء والترتيب
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
