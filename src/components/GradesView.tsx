import { useMemo, useState } from 'react';
import {
  Phone,
  MessageCircle,
  Search,
  Plus,
  Trash2,
  Pencil,
} from 'lucide-react';
import {
  AdminSubTab,
  GradeRecord,
  PlatformState,
  StudentSummary,
  UserAccount,
} from '../types';
import {
  formatArabicDate,
  formatTelUrl,
  formatWhatsAppUrl,
  getGradeLabel,
  getUniqueGroups,
} from '../utils/storage';

interface GradesViewProps {
  currentUser: UserAccount;
  state: PlatformState;
  summaries: StudentSummary[];
  onOpenAdminSection: (subTab: AdminSubTab) => void;
  onEditGrade: (grade: GradeRecord) => void;
  onDeleteGrade: (grade: GradeRecord) => void;
}

export function GradesView({
  currentUser,
  state,
  summaries,
  onOpenAdminSection,
  onEditGrade,
  onDeleteGrade,
}: GradesViewProps) {
  const isAssistant = currentUser.role === 'assistant';
  const canViewAll = currentUser.role === 'teacher' || isAssistant;
  const groups = useMemo(
    () => getUniqueGroups(state.accounts, state.groups),
    [state.accounts, state.groups]
  );

  const [selectedGroup, setSelectedGroup] = useState<string>('الكل');
  const [selectedExam, setSelectedExam] = useState<string>('الكل');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const studentMap = useMemo(() => {
    const map = new Map<string, UserAccount>();
    state.accounts.forEach((acc) => map.set(acc.id, acc));
    return map;
  }, [state.accounts]);

  const examNames = useMemo(() => {
    const set = new Set<string>();
    state.grades.forEach((g) => {
      if (canViewAll || g.studentId === currentUser.id) {
        set.add(g.examName);
      }
    });
    return Array.from(set);
  }, [state.grades, canViewAll, currentUser.id]);

  const filteredGrades = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...state.grades]
      .filter((g) => {
        const student = studentMap.get(g.studentId);
        if (!student) return false;
        if (!canViewAll && student.id !== currentUser.id) return false;
        if (canViewAll && selectedGroup !== 'الكل' && student.group !== selectedGroup) {
          return false;
        }
        if (selectedExam !== 'الكل' && g.examName !== selectedExam) {
          return false;
        }
        if (q) {
          const matchesName = student.name.toLowerCase().includes(q);
          const matchesCode = student.code.toLowerCase().includes(q);
          const matchesExam = g.examName.toLowerCase().includes(q);
          return matchesName || matchesCode || matchesExam;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [
    state.grades,
    studentMap,
    canViewAll,
    currentUser.id,
    selectedGroup,
    selectedExam,
    searchQuery,
  ]);

  const personalSummary = !canViewAll
    ? summaries.find((s) => s.student.id === currentUser.id)
    : undefined;

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white">
            {canViewAll ? 'سجل درجات الطلاب' : 'درجاتي الشخصية'}
          </h1>
          <p className="text-xs sm:text-sm text-[#8E9BB0] mt-1">
            {isAssistant
              ? 'تصفية وإدارة النتائج حسب المجموعة والامتحان مع التواصل المباشر مع ولي الأمر.'
              : canViewAll
              ? 'مشاهدة جميع درجات الطلاب مصنّفة حسب المجموعات (صلاحية متابعة وقراءة فقط).'
              : 'استعراض جميع درجات الامتحانات المسجلة وملاحظات الأستاذ.'}
          </p>
        </div>

        {isAssistant && (
          <button
            type="button"
            onClick={() => onOpenAdminSection('grades')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>إضافة درجة جديدة</span>
          </button>
        )}
      </div>

      {/* Personal Summary Strip for Student */}
      {!canViewAll && personalSummary && (
        <section className="grid grid-cols-3 gap-2.5">
          <div className="bg-[#111726] border border-white/[0.08] rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-[#8E9BB0]">المعدل العام</p>
              <p className="text-[10px] font-mono-num text-[#4B5A75] uppercase">AVERAGE</p>
            </div>
            <p className="text-xl sm:text-2xl font-black text-[#E5B338] font-mono-num">
              {personalSummary.average.toFixed(1)}%
            </p>
          </div>
          <div className="bg-[#111726] border border-white/[0.08] rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-[#8E9BB0]">أعلى درجة</p>
              <p className="text-[10px] font-mono-num text-[#4B5A75] uppercase">HIGHEST</p>
            </div>
            <p className="text-xl sm:text-2xl font-black text-[#34D399] font-mono-num">
              {personalSummary.highestScore}%
            </p>
          </div>
          <div className="bg-[#111726] border border-white/[0.08] rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-[#8E9BB0]">الاختبارات</p>
              <p className="text-[10px] font-mono-num text-[#4B5A75] uppercase">EXAMS</p>
            </div>
            <p className="text-xl sm:text-2xl font-black text-[#60A5FA] font-mono-num">
              {personalSummary.examCount}
            </p>
          </div>
        </section>
      )}

      {/* Filter Toolbar + Table */}
      <section className="bg-[#111726] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="p-3.5 sm:p-4 bg-black/20 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {canViewAll && (
            <div
              className="flex items-center gap-1 p-1 bg-[#0B101B] border border-white/[0.06] rounded-lg overflow-x-auto"
              role="tablist"
              aria-label="تصفية حسب المجموعة"
            >
              {['الكل', ...groups].map((group) => {
                const active = selectedGroup === group;
                return (
                  <button
                    key={group}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedGroup(group)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1C263D] text-[#E5B338]'
                        : 'text-[#8E9BB0] hover:text-white'
                    }`}
                  >
                    {group}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:justify-end">
            <div className="relative flex-1 sm:max-w-xs">
              <Search
                className="w-4 h-4 text-[#4B5A75] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={canViewAll ? 'ابحث باسم الطالب أو الامتحان...' : 'ابحث باسم الامتحان...'}
                className="w-full pr-9 pl-3 py-2 text-xs sm:text-sm bg-[#0B101B] border border-white/[0.08] rounded-lg text-white placeholder:text-[#4B5A75] focus:outline-none focus:border-[#E5B338]"
              />
            </div>

            <select
              value={selectedExam}
              onChange={(e) => setSelectedExam(e.target.value)}
              aria-label="تصفية حسب الامتحان"
              className="px-3 py-2 text-xs sm:text-sm bg-[#0B101B] border border-white/[0.08] rounded-lg text-white focus:outline-none focus:border-[#E5B338] cursor-pointer"
            >
              <option value="الكل">جميع الامتحانات</option>
              {examNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-[#0C121E] border-b border-white/[0.08] text-[11px] font-bold text-[#8E9BB0]">
                {canViewAll && <th className="py-3 px-5">اسم الطالب</th>}
                {canViewAll && <th className="py-3 px-4">المجموعة</th>}
                <th className="py-3 px-4">اسم الامتحان</th>
                <th className="py-3 px-4">التاريخ</th>
                <th className="py-3 px-4">الدرجة</th>
                <th className="py-3 px-4">التقدير</th>
                {canViewAll && <th className="py-3 px-4">ولي الأمر</th>}
                {isAssistant && <th className="py-3 px-4 text-left">إجراءات</th>}
                {!canViewAll && <th className="py-3 px-4">ملاحظات الأستاذ</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-sm">
              {filteredGrades.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAssistant ? 8 : canViewAll ? 7 : 5}
                    className="py-12 px-6 text-center text-[#8E9BB0]"
                  >
                    لا توجد درجات مطابقة لمعايير البحث الحالية.
                  </td>
                </tr>
              ) : (
                filteredGrades.map((grade) => {
                  const student = studentMap.get(grade.studentId);
                  if (!student) return null;
                  const pct =
                    grade.maxScore > 0
                      ? Math.round((grade.score / grade.maxScore) * 100)
                      : 0;
                  const assessment = getGradeLabel(pct);
                  const waMessage = `السلام عليكم ولي أمر الطالب ${student.name}، نود إعلامكم بدرجة الطالب في (${grade.examName}) بتاريخ ${grade.date} وهي: ${grade.score} من ${grade.maxScore}. مع تحيات منصة الأستاذ علاء طويرش التعليمية.`;

                  return (
                    <tr
                      key={grade.id}
                      className="hover:bg-[#151D30]/70 transition-colors"
                    >
                      {canViewAll && (
                        <td className="py-3 px-5">
                          <div className="font-bold text-white">{student.name}</div>
                          <div className="text-[11px] text-[#8E9BB0] font-mono-num mt-0.5">
                            {student.code}
                          </div>
                        </td>
                      )}
                      {canViewAll && (
                        <td className="py-3 px-4 text-[#CBD5E1] text-xs whitespace-nowrap">
                          {student.group || '—'}
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">
                          {grade.examName}
                        </div>
                        {canViewAll && grade.notes && (
                          <div className="text-xs text-[#8E9BB0] mt-0.5 truncate max-w-[220px]">
                            {grade.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#8E9BB0] text-xs font-mono-num whitespace-nowrap">
                        {formatArabicDate(grade.date)}
                      </td>
                      <td className="py-3 px-4 font-mono-num whitespace-nowrap">
                        <span className="font-black text-[#E5B338]">
                          {grade.score}
                        </span>
                        <span className="text-[#4B5A75] mx-0.5">/</span>
                        <span className="text-[#8E9BB0]">{grade.maxScore}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`text-xs font-bold ${assessment.colorClass}`}>
                          {assessment.label} ({pct}%)
                        </span>
                      </td>
                      {canViewAll && (
                        <td className="py-3 px-4 whitespace-nowrap">
                          {student.parentPhone ? (
                            <div className="flex items-center gap-1.5">
                              <span
                                dir="ltr"
                                className="text-xs font-semibold text-[#CBD5E1] font-mono-num"
                              >
                                {student.parentPhone}
                              </span>
                              <a
                                href={formatTelUrl(student.parentPhone)}
                                className="p-1.5 rounded-md bg-white/[0.06] hover:bg-[#60A5FA]/20 text-[#CBD5E1] hover:text-[#60A5FA] transition-colors"
                                title="اتصال مباشر بولي الأمر"
                                aria-label={`اتصال بولي أمر ${student.name}`}
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                              <a
                                href={formatWhatsAppUrl(student.parentPhone, waMessage)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-md bg-[#34D399]/10 hover:bg-[#34D399]/25 text-[#34D399] transition-colors"
                                title="إرسال الدرجة عبر واتساب"
                                aria-label={`إرسال واتساب لولي أمر ${student.name}`}
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          ) : (
                            <span className="text-xs text-[#4B5A75]">غير مسجل</span>
                          )}
                        </td>
                      )}
                      {isAssistant && (
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditGrade(grade)}
                              className="p-1.5 rounded-md text-[#8E9BB0] hover:text-[#E5B338] hover:bg-white/[0.06] transition-colors cursor-pointer"
                              title="تعديل الدرجة"
                              aria-label="تعديل الدرجة"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteGrade(grade)}
                              className="p-1.5 rounded-md text-[#8E9BB0] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors cursor-pointer"
                              title="حذف الدرجة"
                              aria-label="حذف الدرجة"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                      {!canViewAll && (
                        <td className="py-3 px-4 text-[#8E9BB0] text-xs sm:text-sm">
                          {grade.notes || '—'}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 bg-[#0C121E] border-t border-white/[0.08] text-xs text-[#8E9BB0] flex items-center justify-between gap-4">
          <span className="font-mono-num">
            إجمالي السجلات المعروضة: {filteredGrades.length}
          </span>
          {canViewAll && (
            <span>انقر على أيقونة الهاتف أو واتساب للتواصل المباشر مع ولي الأمر</span>
          )}
        </div>
      </section>
    </div>
  );
}
