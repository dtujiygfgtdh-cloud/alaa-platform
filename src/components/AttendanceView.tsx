import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Phone,
  MessageCircle,
  Search,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  AdminSubTab,
  AttendanceRecord,
  AttendanceStatus,
  PlatformState,
  UserAccount,
} from '../types';
import {
  formatArabicDate,
  formatTelUrl,
  formatWhatsAppUrl,
  getAttendanceMeta,
  getUniqueGroups,
} from '../utils/storage';

interface AttendanceViewProps {
  currentUser: UserAccount;
  state: PlatformState;
  onOpenAdminSection: (subTab: AdminSubTab) => void;
  onDeleteAttendance: (record: AttendanceRecord) => void;
}

export function AttendanceView({
  currentUser,
  state,
  onOpenAdminSection,
  onDeleteAttendance,
}: AttendanceViewProps) {
  const isAssistant = currentUser.role === 'assistant';
  const canViewAll = currentUser.role === 'teacher' || isAssistant;
  const groups = useMemo(
    () => getUniqueGroups(state.accounts, state.groups),
    [state.accounts, state.groups]
  );

  const [selectedGroup, setSelectedGroup] = useState<string>('الكل');
  const [selectedStatus, setSelectedStatus] = useState<'all' | AttendanceStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const studentMap = useMemo(() => {
    const map = new Map<string, UserAccount>();
    state.accounts.forEach((acc) => map.set(acc.id, acc));
    return map;
  }, [state.accounts]);

  const scopedRecords = useMemo(() => {
    return state.attendance.filter((rec) => {
      const student = studentMap.get(rec.studentId);
      if (!student) return false;
      if (!canViewAll) return student.id === currentUser.id;
      if (selectedGroup !== 'الكل' && student.group !== selectedGroup) return false;
      return true;
    });
  }, [state.attendance, studentMap, canViewAll, currentUser.id, selectedGroup]);

  const stats = useMemo(() => {
    const present = scopedRecords.filter((r) => r.status === 'present').length;
    const absent = scopedRecords.filter((r) => r.status === 'absent').length;
    const excused = scopedRecords.filter((r) => r.status === 'excused').length;
    const total = scopedRecords.length;
    const rate = total > 0 ? Math.round(((present + excused) / total) * 100) : 100;
    return { present, absent, excused, total, rate };
  }, [scopedRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...scopedRecords]
      .filter((rec) => {
        if (selectedStatus !== 'all' && rec.status !== selectedStatus) return false;
        if (q) {
          const student = studentMap.get(rec.studentId);
          if (!student) return false;
          return (
            student.name.toLowerCase().includes(q) ||
            student.code.toLowerCase().includes(q) ||
            rec.date.includes(q) ||
            (rec.notes || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [scopedRecords, selectedStatus, searchQuery, studentMap]);

  const latestAbsences = useMemo(
    () =>
      [...scopedRecords]
        .filter((r) => r.status === 'absent')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [scopedRecords]
  );

  const StatusIcon = ({ status }: { status: AttendanceStatus }) => {
    if (status === 'present') {
      return <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" aria-hidden="true" />;
    }
    if (status === 'absent') {
      return <XCircle className="w-4 h-4 text-[#EF4444] shrink-0" aria-hidden="true" />;
    }
    return <Clock className="w-4 h-4 text-[#E5B338] shrink-0" aria-hidden="true" />;
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white">
            {canViewAll ? 'سجل الحضور والغياب' : 'سجل حضوري الشخصي'}
          </h1>
          <p className="text-xs sm:text-sm text-[#8E9BB0] mt-1">
            {isAssistant
              ? 'إدارة التزام الطلبة في جميع المجموعات مع تنبيهات الغياب والتواصل المباشر مع ولي الأمر.'
              : canViewAll
              ? 'مشاهدة سجل حضور وغياب جميع الطلبة مصنّفاً حسب المجموعات.'
              : 'مراجعة أيام الحضور والإجازات وتنبيهات الغياب المسجلة باسمك.'}
          </p>
        </div>

        {isAssistant && (
          <button
            type="button"
            onClick={() => onOpenAdminSection('attendance')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>تسجيل حضور اليوم</span>
          </button>
        )}
      </div>

      {/* Special Absence Alert Banner */}
      {latestAbsences.length > 0 && (
        <div
          className="bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-xl p-4 flex items-start gap-3"
          role="alert"
        >
          <div className="p-2 bg-[#EF4444]/20 text-[#FCA5A5] rounded-lg shrink-0">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="text-xs sm:text-sm text-[#FECACA] leading-relaxed">
            <p className="font-extrabold text-white">
              {canViewAll
                ? `تنبيه متابعة: توجد (${latestAbsences.length}) حالة غياب مسجلة ضمن العرض الحالي`
                : `تنبيه هام: تم تسجيل (${latestAbsences.length}) حالة غياب في سجلك`}
            </p>
            <p className="mt-0.5 text-[#FCA5A5]/90 font-mono-num">
              {canViewAll
                ? 'يرجى التواصل مع أولياء الأمور عبر زر الاتصال أو واتساب المرفق بجانب كل سجل غياب.'
                : `آخر غياب مسجل بتاريخ ${formatArabicDate(latestAbsences[0].date)}. يرجى مراجعة إدارة المعهد أو إبلاغ ولي الأمر لتقديم العذر الرسمي.`}
            </p>
          </div>
        </div>
      )}

      {/* Attendance Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-[#111726] border border-white/[0.08] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-[#8E9BB0]">حالات الحضور</p>
            <p className="text-[10px] font-mono-num text-[#4B5A75] uppercase">PRESENT</p>
          </div>
          <p className="text-2xl font-black text-[#34D399] font-mono-num">
            {stats.present}
          </p>
        </div>
        <div className="bg-[#111726] border border-white/[0.08] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-[#8E9BB0]">حالات الغياب</p>
            <p className="text-[10px] font-mono-num text-[#4B5A75] uppercase">ABSENT</p>
          </div>
          <p className="text-2xl font-black text-[#EF4444] font-mono-num">
            {stats.absent}
          </p>
        </div>
        <div className="bg-[#111726] border border-white/[0.08] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-[#8E9BB0]">إجازات رسمية</p>
            <p className="text-[10px] font-mono-num text-[#4B5A75] uppercase">EXCUSED</p>
          </div>
          <p className="text-2xl font-black text-[#E5B338] font-mono-num">
            {stats.excused}
          </p>
        </div>
        <div className="bg-[#111726] border border-white/[0.08] rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-[#8E9BB0]">نسبة الالتزام</p>
            <p className="text-[10px] font-mono-num text-[#4B5A75] uppercase">RATE</p>
          </div>
          <p className="text-2xl font-black text-[#60A5FA] font-mono-num">
            {stats.rate}%
          </p>
        </div>
      </section>

      {/* Filters Toolbar + Table */}
      <section className="bg-[#111726] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="p-3.5 sm:p-4 bg-black/20 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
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

            <div
              className="flex items-center gap-1 p-1 bg-[#0B101B] border border-white/[0.06] rounded-lg"
              role="tablist"
              aria-label="تصفية حسب الحالة"
            >
              {(
                [
                  { key: 'all', label: 'الكل' },
                  { key: 'present', label: 'حاضر' },
                  { key: 'absent', label: 'غائب' },
                  { key: 'excused', label: 'مجاز' },
                ] as const
              ).map((opt) => {
                const active = selectedStatus === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedStatus(opt.key)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1C263D] text-[#E5B338]'
                        : 'text-[#8E9BB0] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative flex-1 sm:max-w-xs lg:mr-auto">
            <Search
              className="w-4 h-4 text-[#4B5A75] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={canViewAll ? 'ابحث باسم الطالب أو التاريخ...' : 'ابحث بالتاريخ أو الملاحظة...'}
              className="w-full pr-9 pl-3 py-2 text-xs sm:text-sm bg-[#0B101B] border border-white/[0.08] rounded-lg text-white placeholder:text-[#4B5A75] focus:outline-none focus:border-[#E5B338]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse min-w-[740px]">
            <thead>
              <tr className="bg-[#0C121E] border-b border-white/[0.08] text-[11px] font-bold text-[#8E9BB0]">
                {canViewAll && <th className="py-3 px-5">اسم الطالب</th>}
                {canViewAll && <th className="py-3 px-4">المجموعة</th>}
                <th className="py-3 px-4">التاريخ</th>
                <th className="py-3 px-4">الحالة</th>
                {canViewAll && <th className="py-3 px-4">ولي الأمر</th>}
                <th className="py-3 px-4">الملاحظات والتنبيه</th>
                {isAssistant && <th className="py-3 px-4 text-left">حذف</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-sm">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAssistant ? 7 : canViewAll ? 6 : 3}
                    className="py-12 px-6 text-center text-[#8E9BB0]"
                  >
                    لا توجد سجلات حضور مطابقة للتصفية المختارة.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => {
                  const student = studentMap.get(rec.studentId);
                  if (!student) return null;
                  const meta = getAttendanceMeta(rec.status);
                  const isAbsent = rec.status === 'absent';
                  const waText = isAbsent
                    ? `تنبيه غياب من منصة الأستاذ علاء طويرش: نود إبلاغكم بأن الطالب/ة (${student.name}) تغيّب عن المحاضرة بتاريخ ${rec.date}. يرجى المتابعة معنا.`
                    : `تحية طيبة ولي أمر الطالب ${student.name}، سجل الحضور بتاريخ ${rec.date}: (${meta.label}). منصة الأستاذ علاء طويرش التعليمية.`;

                  return (
                    <tr
                      key={rec.id}
                      className={`transition-colors ${
                        isAbsent
                          ? 'bg-[#EF4444]/[0.05] hover:bg-[#EF4444]/[0.09]'
                          : 'hover:bg-[#151D30]/70'
                      }`}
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
                      <td className="py-3 px-4 text-[#CBD5E1] text-xs font-mono-num whitespace-nowrap font-medium">
                        {formatArabicDate(rec.date)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-extrabold ${meta.textClass}`}>
                          <StatusIcon status={rec.status} />
                          <span>{meta.label}</span>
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
                                title="اتصال بولي الأمر"
                                aria-label={`اتصال بولي أمر ${student.name}`}
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                              <a
                                href={formatWhatsAppUrl(student.parentPhone, waText)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`p-1.5 rounded-md transition-colors ${
                                  isAbsent
                                    ? 'bg-[#EF4444]/15 hover:bg-[#EF4444]/30 text-[#FCA5A5]'
                                    : 'bg-[#34D399]/10 hover:bg-[#34D399]/25 text-[#34D399]'
                                }`}
                                title={isAbsent ? 'إرسال تنبيه غياب عبر واتساب' : 'إرسال عبر واتساب'}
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
                      <td className="py-3 px-4 text-xs sm:text-sm text-[#8E9BB0]">
                        {rec.notes ? (
                          <span className={isAbsent ? 'text-[#FCA5A5] font-medium' : ''}>
                            {rec.notes}
                          </span>
                        ) : isAbsent ? (
                          <span className="text-[#FCA5A5] font-medium">
                            يرجى المتابعة مع ولي الأمر وتوضيح سبب الغياب
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      {isAssistant && (
                        <td className="py-3 px-4 text-left whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onDeleteAttendance(rec)}
                            className="p-1.5 rounded-md text-[#8E9BB0] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors cursor-pointer"
                            title="حذف السجل"
                            aria-label="حذف السجل"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 bg-[#0C121E] border-t border-white/[0.08] text-xs text-[#8E9BB0] font-mono-num">
          إجمالي السجلات المعروضة: {filteredRecords.length}
        </div>
      </section>
    </div>
  );
}
