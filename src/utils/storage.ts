import {
  ASSISTANT_DEFAULT_PASSWORD,
  CLEANUP_VERSION,
  createSeedState,
  OWNER_ASSISTANT_ACCOUNT,
} from '../data/seedData';
import {
  AnnouncementCategory,
  AttendanceStatus,
  PlatformState,
  Role,
  StudentSummary,
  UserAccount,
} from '../types';

const STORAGE_KEY = 'alaa_twaireesh_platform_state_v1';
const SESSION_KEY = 'alaa_twaireesh_active_session_v1';
const LOCAL_CLEANUP_KEY = 'alaa_twaireesh_cleanup_version_v1';

export function loadPlatformState(): PlatformState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      savePlatformState(seed);
      localStorage.setItem(LOCAL_CLEANUP_KEY, CLEANUP_VERSION);
      return seed;
    }
    const parsed = JSON.parse(raw) as PlatformState;
    if (!parsed || !Array.isArray(parsed.accounts) || !parsed.settings) {
      const seed = createSeedState();
      savePlatformState(seed);
      localStorage.setItem(LOCAL_CLEANUP_KEY, CLEANUP_VERSION);
      return seed;
    }
    let changed = false;
    if (!Array.isArray(parsed.groups) || parsed.groups.length === 0) {
      parsed.groups = getUniqueGroups(parsed.accounts);
      changed = true;
    }

    const appliedCleanup = localStorage.getItem(LOCAL_CLEANUP_KEY);
    if (appliedCleanup !== CLEANUP_VERSION) {
      // One-time cleanup: delete all students (plus grades/attendance) and announcements,
      // and set Ahmed Malik code & password to ali1995q.
      parsed.accounts = parsed.accounts.filter((acc) => acc.role !== 'student');
      parsed.grades = [];
      parsed.attendance = [];
      parsed.announcements = [];
      parsed.accounts = parsed.accounts.map((acc) => {
        if (isOwnerAssistant(acc)) {
          return {
            ...acc,
            code: OWNER_ASSISTANT_ACCOUNT.code,
            password: OWNER_ASSISTANT_ACCOUNT.password,
            isOwner: true,
          };
        }
        return acc;
      });
      localStorage.setItem(LOCAL_CLEANUP_KEY, CLEANUP_VERSION);
      changed = true;
    }

    parsed.accounts = parsed.accounts.map((acc) => {
      if (isOwnerAssistant(acc)) {
        if (!acc.isOwner) {
          changed = true;
          return { ...acc, isOwner: true };
        }
        return acc;
      }
      if (acc.role === 'assistant' && acc.password !== ASSISTANT_DEFAULT_PASSWORD) {
        changed = true;
        return { ...acc, password: ASSISTANT_DEFAULT_PASSWORD };
      }
      return acc;
    });
    if (!parsed.accounts.some((acc) => isOwnerAssistant(acc))) {
      parsed.accounts.unshift({
        ...OWNER_ASSISTANT_ACCOUNT,
        createdAt: getTodayDateString(),
      });
      changed = true;
    }
    if (changed) {
      savePlatformState(parsed);
    }
    return parsed;
  } catch {
    return createSeedState();
  }
}

export function savePlatformState(state: PlatformState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetPlatformState(): PlatformState {
  const seed = createSeedState();
  savePlatformState(seed);
  return seed;
}

export function loadSessionUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveSessionUserId(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(SESSION_KEY, userId);
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getTodayDateString(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function getCurrentDateTimeLabel(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('07') && digits.length === 11) {
    return `964${digits.slice(1)}`;
  }
  if (digits.startsWith('05') && digits.length === 10) {
    return `966${digits.slice(1)}`;
  }
  if (digits.startsWith('01') && digits.length === 11) {
    return `20${digits.slice(1)}`;
  }
  return digits;
}

export function formatWhatsAppUrl(phone: string, message?: string): string {
  const normalized = normalizePhoneForWhatsApp(phone);
  if (!normalized) return '#';
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${normalized}${query}`;
}

export function formatTelUrl(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '#';
}

export function getGradeLabel(percentage: number): {
  label: string;
  colorClass: string;
} {
  if (percentage >= 90) {
    return { label: 'ممتاز', colorClass: 'text-[#34D399]' };
  }
  if (percentage >= 80) {
    return { label: 'جيد جداً', colorClass: 'text-[#60A5FA]' };
  }
  if (percentage >= 70) {
    return { label: 'جيد', colorClass: 'text-[#E5B338]' };
  }
  if (percentage >= 50) {
    return { label: 'متوسط', colorClass: 'text-amber-300' };
  }
  return { label: 'يحتاج متابعة', colorClass: 'text-[#EF4444]' };
}

export function getAttendanceMeta(status: AttendanceStatus): {
  label: string;
  textClass: string;
  bgClass: string;
} {
  switch (status) {
    case 'present':
      return {
        label: 'حاضر',
        textClass: 'text-[#34D399]',
        bgClass: 'bg-emerald-500/10 border-emerald-500/25',
      };
    case 'absent':
      return {
        label: 'غائب',
        textClass: 'text-[#EF4444]',
        bgClass: 'bg-red-500/10 border-red-500/25',
      };
    case 'excused':
      return {
        label: 'مجاز',
        textClass: 'text-[#E5B338]',
        bgClass: 'bg-[#E5B338]/10 border-[#E5B338]/30',
      };
  }
}

export function getCategoryLabel(category: AnnouncementCategory): {
  label: string;
  colorClass: string;
} {
  switch (category) {
    case 'urgent':
      return { label: 'عاجل', colorClass: 'text-[#EF4444]' };
    case 'exam':
      return { label: 'امتحانات', colorClass: 'text-[#E5B338]' };
    case 'schedule':
      return { label: 'جداول', colorClass: 'text-[#60A5FA]' };
    case 'general':
      return { label: 'عام', colorClass: 'text-[#8E9BB0]' };
  }
}

export function isOwnerAssistant(account?: UserAccount | null): boolean {
  if (!account || account.role !== 'assistant') return false;
  if (account.isOwner === true) return true;
  const normalizedName = account.name
    .trim()
    .replace(/[أإآ]/g, 'ا')
    .replace(/\s+/g, ' ');
  return normalizedName.includes('احمد مالك');
}

export function getRoleLabel(role: Role): string {
  switch (role) {
    case 'teacher':
      return 'الأستاذ';
    case 'assistant':
      return 'مساعد';
    case 'student':
      return 'طالب';
  }
}

export function getAccountRoleLabel(account: UserAccount): string {
  if (isOwnerAssistant(account)) {
    return 'المساعد المالك';
  }
  return getRoleLabel(account.role);
}

export function computeStudentSummaries(state: PlatformState): StudentSummary[] {
  const students = state.accounts.filter((acc) => acc.role === 'student');
  return students.map((student) => {
    const studentGrades = state.grades.filter((g) => g.studentId === student.id);
    const studentAttendance = state.attendance.filter(
      (a) => a.studentId === student.id
    );

    const percentages = studentGrades.map((g) =>
      g.maxScore > 0 ? (g.score / g.maxScore) * 100 : 0
    );
    const average =
      percentages.length > 0
        ? percentages.reduce((sum, val) => sum + val, 0) / percentages.length
        : 0;

    return {
      student,
      average: Math.round(average * 10) / 10,
      examCount: studentGrades.length,
      highestScore:
        percentages.length > 0 ? Math.round(Math.max(...percentages)) : 0,
      lowestScore:
        percentages.length > 0 ? Math.round(Math.min(...percentages)) : 0,
      presentCount: studentAttendance.filter((a) => a.status === 'present')
        .length,
      absentCount: studentAttendance.filter((a) => a.status === 'absent')
        .length,
      excusedCount: studentAttendance.filter((a) => a.status === 'excused')
        .length,
    };
  });
}

export function getUniqueGroups(
  accounts: UserAccount[],
  savedGroups?: string[]
): string[] {
  const set = new Set<string>(
    savedGroups && savedGroups.length > 0
      ? savedGroups
      : ['معهد النخبة', 'معهد الأمل', 'مدرسة التفوق']
  );
  accounts.forEach((acc) => {
    if (acc.role === 'student' && acc.group?.trim()) {
      set.add(acc.group.trim());
    }
  });
  return Array.from(set);
}

export function formatArabicDate(dateStr: string): string {
  if (!dateStr) return '—';
  const normalized = dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  const day = d.getDate();
  const year = d.getFullYear();
  const months = [
    'يناير',
    'فبراير',
    'مارس',
    'أبريل',
    'مايو',
    'يونيو',
    'يوليو',
    'أغسطس',
    'سبتمبر',
    'أكتوبر',
    'نوفمبر',
    'ديسمبر',
  ];
  return `${day} ${months[d.getMonth()]} ${year}`;
}

export function formatArabicDateTime(dateStr: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const day = d.getDate();
  const year = d.getFullYear();
  const months = [
    'يناير',
    'فبراير',
    'مارس',
    'أبريل',
    'مايو',
    'يونيو',
    'يوليو',
    'أغسطس',
    'سبتمبر',
    'أكتوبر',
    'نوفمبر',
    'ديسمبر',
  ];
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const period = hours >= 12 ? 'م' : 'ص';
  hours = hours % 12 || 12;
  return `${day} ${months[d.getMonth()]} ${year} · ${hours}:${minutes} ${period}`;
}
