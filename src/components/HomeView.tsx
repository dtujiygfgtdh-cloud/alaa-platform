import { useEffect, useState } from 'react';
import {
  Award,
  CalendarClock,
  ArrowLeft,
  Medal,
  Trophy,
  AlertTriangle,
  Pencil,
} from 'lucide-react';
import {
  AdminSubTab,
  PlatformState,
  StudentSummary,
  TabKey,
  UserAccount,
} from '../types';
import {
  formatArabicDate,
  formatArabicDateTime,
  getAccountRoleLabel,
  getCategoryLabel,
  isOwnerAssistant,
} from '../utils/storage';
import { UrgentTicker } from './UrgentTicker';
import { DEFAULT_HONOR_ROLL_CONFIG } from './HonorRollControl';

const BANNER_BG_IMAGE =
  '/src/assets/images/ministerial_banner_bg_1797625820530.jpg';

interface HomeViewProps {
  currentUser: UserAccount;
  state: PlatformState;
  summaries: StudentSummary[];
  onNavigateTab: (tab: TabKey) => void;
  onOpenAdminSection: (subTab: AdminSubTab) => void;
}

interface TimeRemaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
}

function getTimeRemaining(targetIso: string): TimeRemaining {
  const target = new Date(targetIso).getTime();
  if (Number.isNaN(target)) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true };
  }
  const diff = target - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, isPast: false };
}

export function HomeView({
  currentUser,
  state,
  summaries,
  onNavigateTab,
  onOpenAdminSection,
}: HomeViewProps) {
  const isAssistant = currentUser.role === 'assistant';
  const isOwner = isOwnerAssistant(currentUser);
  const canViewAll = currentUser.role === 'teacher' || isAssistant;
  const [countdown, setCountdown] = useState<TimeRemaining>(() =>
    getTimeRemaining(state.settings.ministerialExamDate)
  );
  const [bannerImgFailed, setBannerImgFailed] = useState(false);

  useEffect(() => {
    setCountdown(getTimeRemaining(state.settings.ministerialExamDate));
    const timer = window.setInterval(() => {
      setCountdown(getTimeRemaining(state.settings.ministerialExamDate));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [state.settings.ministerialExamDate]);

  const honorRoll = state.settings.honorRoll
    ? { ...DEFAULT_HONOR_ROLL_CONFIG, ...state.settings.honorRoll }
    : DEFAULT_HONOR_ROLL_CONFIG;

  const autoTopFour = [...summaries]
    .filter((s) => s.examCount > 0)
    .sort((a, b) => b.average - a.average || b.highestScore - a.highestScore)
    .slice(0, 4);

  const displayedHonorCards =
    honorRoll.mode === 'manual'
      ? honorRoll.entries.map((entry) => ({
          id: entry.id,
          name: entry.name,
          group: entry.group,
          metaText: entry.note || '',
          scoreText: entry.scoreLabel,
        }))
      : autoTopFour.map((item) => ({
          id: item.student.id,
          name: item.student.name,
          group: item.student.group || '',
          metaText: `${item.examCount} امتحانات`,
          scoreText: `${item.average.toFixed(1)}%`,
        }));

  const studentSummary = !canViewAll
    ? summaries.find((s) => s.student.id === currentUser.id)
    : undefined;

  const studentRank = !canViewAll
    ? [...summaries]
        .filter((s) => s.examCount > 0)
        .sort((a, b) => b.average - a.average || b.highestScore - a.highestScore)
        .findIndex((s) => s.student.id === currentUser.id) + 1
    : 0;

  const lockedCount = state.accounts.filter(
    (a) => a.role === 'student' && a.isLocked
  ).length;
  const totalStudents = state.accounts.filter((a) => a.role === 'student').length;
  const totalAbsences = state.attendance.filter((a) => a.status === 'absent').length;
  const gradedSummaries = summaries.filter((s) => s.examCount > 0);
  const overallAvg =
    gradedSummaries.length > 0
      ? (
          gradedSummaries.reduce((sum, s) => sum + s.average, 0) /
          gradedSummaries.length
        ).toFixed(1)
      : '0.0';

  const allVisibleAnnouncements = [...state.announcements]
    .filter(
      (ann) =>
        canViewAll ||
        ann.targetGroup === 'الكل' ||
        ann.targetGroup === currentUser.group
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const importantAnnouncements = allVisibleAnnouncements.filter(
    (ann) => ann.category === 'urgent'
  );
  const visibleAnnouncements = allVisibleAnnouncements.slice(0, 3);

  const countdownBlocks = [
    { label: 'يوم', value: countdown.days },
    { label: 'ساعة', value: countdown.hours },
    { label: 'دقيقة', value: countdown.minutes },
    { label: 'ثانية', value: countdown.seconds },
  ];

  const rankLabels = [
    'المركز الأول',
    'المركز الثاني',
    'المركز الثالث',
    'المركز الرابع',
    'المركز الخامس',
    'المركز السادس',
    'المركز السابع',
    'المركز الثامن',
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Urgent News Ticker */}
      <UrgentTicker
        text={state.settings.tickerText}
        canEdit={isAssistant}
        onEditClick={() => onOpenAdminSection('settings')}
      />

      {/* Important Announcements Bar (shown ONLY when urgent announcements exist) */}
      {importantAnnouncements.length > 0 && (
        <section
          className="bg-[#E5B338]/10 border border-[#E5B338]/30 rounded-xl px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          role="region"
          aria-label="شريط التبليغات المهمة"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 p-2 bg-[#E5B338] text-black rounded-lg shrink-0">
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2 text-xs text-[#E5B338]">
                <span className="font-extrabold">تبليغ مهم</span>
                {importantAnnouncements.length > 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      ({importantAnnouncements.length}) تبليغات مهمة
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-[#8E9BB0]">
                  {formatArabicDate(importantAnnouncements[0].createdAt)}
                </span>
              </div>
              <p className="mt-0.5 text-sm sm:text-base font-extrabold text-white truncate">
                {importantAnnouncements[0].title}
              </p>
              <p className="text-xs sm:text-sm text-[#CBD5E1] line-clamp-1 mt-0.5">
                {importantAnnouncements[0].body}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('announcements')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-extrabold text-black bg-[#E5B338] hover:bg-[#F0C454] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>عرض التبليغات المهمة</span>
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* Greeting & Quick Contextual Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-3 border-b border-white/[0.08]">
        <div>
          <p className="text-xs font-bold text-[#E5B338] font-mono-num">
            {getAccountRoleLabel(currentUser)}
            {isOwner ? ' · صلاحيات كاملة' : ''}
            {currentUser.group ? ` · ${currentUser.group}` : ''} ·{' '}
            {state.settings.academicYear}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-black text-white leading-tight">
            أهلاً بك، {currentUser.name}
          </h1>
        </div>
        {canViewAll && currentUser.role === 'teacher' && (
          <button
            type="button"
            onClick={() => onNavigateTab('announcements')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:from-[#F0C454] hover:to-[#D6A329] text-black rounded-md text-xs sm:text-sm font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>إرسال تبليغ للطلبة</span>
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
        {isAssistant && (
          <button
            type="button"
            onClick={() => onOpenAdminSection('students')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:from-[#F0C454] hover:to-[#D6A329] text-black rounded-md text-xs sm:text-sm font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>إدارة الحسابات وفك القفل</span>
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
        {!canViewAll && studentSummary && studentSummary.absentCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigateTab('attendance')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-[#EF4444] rounded-md text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-mono-num">
              لديك ({studentSummary.absentCount}) حالة غياب مسجلة — عرض السجل
            </span>
          </button>
        )}
      </div>

      {/* Live Ministerial Exam Countdown Hero */}
      <section className="relative rounded-xl overflow-hidden bg-[#111726] text-white border border-white/[0.08]">
        {!bannerImgFailed ? (
          <img
            src={BANNER_BG_IMAGE}
            alt="خلفية معمارية أكاديمية باللون الأزرق الداكن والذهبي"
            referrerPolicy="no-referrer"
            onError={() => setBannerImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-35"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0B101B] via-[#111726] to-[#151D30]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-l from-[#090D14]/95 via-[#111726]/80 to-[#090D14]/70" />

        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 text-[#E5B338] text-xs font-bold mb-2">
              <CalendarClock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>العداد التنازلي الرسمي</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black leading-tight text-balance text-white">
              {state.settings.ministerialExamTitle}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-[#8E9BB0] font-mono-num">
              الموعد المقرر: {formatArabicDateTime(state.settings.ministerialExamDate)}
            </p>
            {isAssistant && (
              <button
                type="button"
                onClick={() => onOpenAdminSection('settings')}
                className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-black bg-[#E5B338] hover:bg-[#F0C454] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>تعديل موعد الامتحان</span>
              </button>
            )}
          </div>

          {countdown.isPast ? (
            <div className="bg-[#0B101B]/80 border border-white/[0.12] rounded-xl px-6 py-5 text-center backdrop-blur-sm">
              <p className="text-lg font-black text-[#E5B338]">
                حان موعد الامتحان الوزاري
              </p>
              <p className="text-xs text-[#8E9BB0] mt-1">
                نتمنى لجميع طلبتنا الأعزاء دوام التوفيق والنجاح.
              </p>
            </div>
          ) : (
            <div
              className="grid grid-cols-4 gap-2.5 sm:gap-3 shrink-0"
              aria-label="الوقت المتبقي للامتحان الوزاري"
            >
              {countdownBlocks.map((block) => (
                <div
                  key={block.label}
                  className="min-w-[66px] sm:min-w-[84px] px-2.5 sm:px-4 py-3.5 sm:py-4 rounded-lg bg-[#0B101B]/85 border border-[#E5B338]/25 text-center backdrop-blur-sm"
                >
                  <div className="text-2xl sm:text-3xl font-black text-[#E5B338] font-mono-num leading-none">
                    {String(block.value).padStart(2, '0')}
                  </div>
                  <div className="mt-2 text-xs font-semibold text-[#8E9BB0]">
                    {block.label}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Variation 2 4-Column Key Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {canViewAll ? (
          <>
            <div className="bg-[#111726] border border-white/[0.08] rounded-lg px-4 py-3.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-[#8E9BB0]">إجمالي الطلاب</p>
                <p className="mt-1 text-2xl font-black text-[#60A5FA] font-mono-num leading-none">
                  {totalStudents}
                </p>
              </div>
              <span className="font-mono text-[10px] text-[#4B5A75] hidden sm:inline">
                STUDENTS
              </span>
            </div>
            <div className="bg-[#111726] border border-white/[0.08] rounded-lg px-4 py-3.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-[#8E9BB0]">المعدل العام</p>
                <p className="mt-1 text-2xl font-black text-[#E5B338] font-mono-num leading-none">
                  {overallAvg}%
                </p>
              </div>
              <span className="font-mono text-[10px] text-[#4B5A75] hidden sm:inline">
                AVERAGE
              </span>
            </div>
            <div className="bg-[#111726] border border-white/[0.08] rounded-lg px-4 py-3.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-[#8E9BB0]">حالات الغياب</p>
                <p className="mt-1 text-2xl font-black text-[#EF4444] font-mono-num leading-none">
                  {totalAbsences}
                </p>
              </div>
              <span className="font-mono text-[10px] text-[#4B5A75] hidden sm:inline">
                ABSENCES
              </span>
            </div>
            {isAssistant ? (
              <button
                type="button"
                onClick={() => onOpenAdminSection('students')}
                className="bg-[#111726] hover:bg-[#151D30] border border-white/[0.08] rounded-lg px-4 py-3.5 flex items-center justify-between gap-2 text-right transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-[11px] font-semibold text-[#8E9BB0]">
                    بانتظار فك القفل
                  </p>
                  <p className="mt-1 text-2xl font-black text-[#34D399] font-mono-num leading-none">
                    {lockedCount}
                  </p>
                </div>
                <span className="font-mono text-[10px] text-[#4B5A75] hidden sm:inline">
                  LOCKED
                </span>
              </button>
            ) : (
              <div className="bg-[#111726] border border-white/[0.08] rounded-lg px-4 py-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-[#8E9BB0]">عدد المجموعات</p>
                  <p className="mt-1 text-2xl font-black text-[#34D399] font-mono-num leading-none">
                    {state.groups.length}
                  </p>
                </div>
                <span className="font-mono text-[10px] text-[#4B5A75] hidden sm:inline">
                  GROUPS
                </span>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="bg-[#111726] border border-white/[0.08] rounded-lg px-4 py-3.5">
              <p className="text-[11px] font-semibold text-[#8E9BB0]">معدلك الشخصي</p>
              <p className="mt-1 text-2xl font-black text-[#E5B338] font-mono-num leading-none">
                {studentSummary ? `${studentSummary.average}%` : '—'}
              </p>
            </div>
            <div className="bg-[#111726] border border-white/[0.08] rounded-lg px-4 py-3.5">
              <p className="text-[11px] font-semibold text-[#8E9BB0]">الترتيب على المنصة</p>
              <p className="mt-1 text-2xl font-black text-[#60A5FA] font-mono-num leading-none">
                {studentRank > 0 ? `#${studentRank}` : '—'}
              </p>
            </div>
            <div className="bg-[#111726] border border-white/[0.08] rounded-lg px-4 py-3.5">
              <p className="text-[11px] font-semibold text-[#8E9BB0]">عدد الامتحانات</p>
              <p className="mt-1 text-2xl font-black text-white font-mono-num leading-none">
                {studentSummary?.examCount ?? 0}
              </p>
            </div>
            <div className="bg-[#111726] border border-white/[0.08] rounded-lg px-4 py-3.5">
              <p className="text-[11px] font-semibold text-[#8E9BB0]">الحضور / الغياب</p>
              <p className="mt-1 text-2xl font-black font-mono-num leading-none">
                <span className="text-[#34D399]">{studentSummary?.presentCount ?? 0}</span>
                <span className="mx-1.5 text-[#4B5A75] font-normal">/</span>
                <span className="text-[#EF4444]">{studentSummary?.absentCount ?? 0}</span>
              </p>
            </div>
          </>
        )}
      </section>

      {/* Main Content Grid: Honor Roll + Latest Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {honorRoll.visible && (
          <section className="lg:col-span-7 bg-[#111726] border border-white/[0.08] rounded-xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
              <div>
                <h2 className="text-lg font-black text-white flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-[#E5B338]" aria-hidden="true" />
                  <span>{honorRoll.title}</span>
                </h2>
                <p className="text-xs text-[#8E9BB0] mt-0.5">{honorRoll.subtitle}</p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => onOpenAdminSection('honor_roll')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#E5B338] bg-[#E5B338]/15 hover:bg-[#E5B338]/25 border border-[#E5B338]/30 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" aria-hidden="true" />
                    <span>تعديل اللوحة</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigateTab('grades')}
                  className="text-xs font-bold text-[#8E9BB0] hover:text-[#E5B338] inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <span>سجل الدرجات</span>
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {displayedHonorCards.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#8E9BB0]">
                {honorRoll.mode === 'manual'
                  ? 'لم تتم إضافة أسماء إلى لوحة الشرف بعد.'
                  : 'لا توجد درجات مسجلة بعد لعرض لوحة الشرف.'}
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {displayedHonorCards.map((item, idx) => {
                  const isFirst = idx === 0;
                  const RankIcon = isFirst ? Trophy : idx === 1 ? Award : Medal;
                  return (
                    <div
                      key={item.id}
                      className={`p-4 rounded-lg border transition-colors ${
                        isFirst
                          ? 'bg-[#E5B338]/[0.07] border-[#E5B338]/30'
                          : 'bg-[#0B101B] border-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${
                            isFirst
                              ? 'bg-[#E5B338] text-black'
                              : idx === 1
                              ? 'bg-[#60A5FA]/15 text-[#60A5FA]'
                              : idx === 2
                              ? 'bg-[#34D399]/15 text-[#34D399]'
                              : 'bg-[#192338] text-[#8E9BB0]'
                          }`}
                        >
                          <RankIcon className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-[#E5B338]">
                            {rankLabels[idx] || `المركز ${idx + 1}`}
                          </p>
                          <h3 className="text-sm font-extrabold text-white truncate">
                            {item.name}
                          </h3>
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-baseline justify-between gap-2">
                        <div className="text-xs text-[#8E9BB0] truncate">
                          <span>{item.group}</span>
                          {item.metaText && (
                            <>
                              <span className="mx-1.5 text-[#4B5A75]" aria-hidden="true">·</span>
                              <span className="font-mono-num">{item.metaText}</span>
                            </>
                          )}
                        </div>
                        <div className="text-lg font-black text-white font-mono-num shrink-0">
                          {item.scoreText}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Latest Announcements */}
        <section
          className={`${
            honorRoll.visible ? 'lg:col-span-5' : 'lg:col-span-12'
          } bg-[#111726] border border-white/[0.08] rounded-xl p-5 sm:p-6`}
        >
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
            <div>
              <h2 className="text-lg font-black text-white">آخر التبليغات</h2>
              <p className="text-xs text-[#8E9BB0] mt-0.5">
                أحدث الإشعارات المرسلة من إدارة المنصة
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('announcements')}
              className="text-xs font-bold text-[#8E9BB0] hover:text-[#E5B338] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <span>عرض الكل</span>
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {visibleAnnouncements.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#8E9BB0]">
              لا توجد تبليغات منشورة حالياً.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {visibleAnnouncements.map((ann) => {
                const cat = getCategoryLabel(ann.category);
                return (
                  <article key={ann.id} className="py-3.5 first:pt-4 last:pb-1">
                    <div className="flex items-center flex-wrap gap-1.5 text-xs text-[#8E9BB0] mb-1">
                      <span className={`font-bold ${cat.colorClass}`}>{cat.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {formatArabicDate(ann.createdAt)}
                      </span>
                      {ann.targetGroup !== 'الكل' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{ann.targetGroup}</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-white leading-snug">
                      {ann.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#8E9BB0] leading-relaxed line-clamp-2">
                      {ann.body}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
