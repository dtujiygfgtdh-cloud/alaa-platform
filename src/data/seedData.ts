import { PlatformState } from '../types';

export const DEFAULT_GROUPS = [
  'معهد النخبة',
  'معهد الأمل',
  'مدرسة التفوق',
] as const;

function getFutureDateTimeLocal(daysAhead: number, hour = 7, minute = 0): string {
  const target = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  target.setHours(hour, minute, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
}

function getPastDate(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const ASSISTANT_DEFAULT_PASSWORD = '11112';

export const OWNER_ASSISTANT_ID = 'acc-asst-owner';

export const OWNER_ASSISTANT_CODE = 'ali1995q';

export const OWNER_ASSISTANT_PASSWORD = 'ali1995q';

export const CLEANUP_VERSION = 'wipe_students_announcements_ali1995q_v1';

export const OWNER_ASSISTANT_ACCOUNT = {
  id: OWNER_ASSISTANT_ID,
  code: OWNER_ASSISTANT_CODE,
  password: OWNER_ASSISTANT_PASSWORD,
  name: 'أحمد مالك',
  role: 'assistant' as const,
  isOwner: true,
  isLocked: false,
};

export const DEMO_CODES = {
  teacher: { code: 'AT-ADMIN', password: '123456' },
  assistant: {
    code: OWNER_ASSISTANT_ACCOUNT.code,
    password: OWNER_ASSISTANT_ACCOUNT.password,
  },
  student: { code: '', password: '' },
};

export function createSeedState(): PlatformState {
  return {
    accounts: [
      {
        id: 'acc-teacher-1',
        code: 'AT-ADMIN',
        password: '123456',
        name: 'الأستاذ علاء طويرش',
        role: 'teacher',
        isLocked: false,
        createdAt: getPastDate(120),
      },
      {
        ...OWNER_ASSISTANT_ACCOUNT,
        createdAt: getPastDate(115),
      },
      {
        id: 'acc-asst-1',
        code: 'AT-ASST1',
        password: ASSISTANT_DEFAULT_PASSWORD,
        name: 'أ. سيف الدين العبيدي',
        role: 'assistant',
        isLocked: false,
        createdAt: getPastDate(100),
      },
      {
        id: 'acc-asst-2',
        code: 'AT-ASST2',
        password: ASSISTANT_DEFAULT_PASSWORD,
        name: 'أ. نور الهدى الجبوري',
        role: 'assistant',
        isLocked: false,
        createdAt: getPastDate(95),
      },
    ],
    groups: [...DEFAULT_GROUPS],
    grades: [],
    attendance: [],
    announcements: [],
    settings: {
      tickerText:
        'أهلاً بكم في منصة الأستاذ علاء طويرش التعليمية · تابعوا الدرجات وسجل الحضور والتبليغات الرسمية أولاً بأول.',
      ministerialExamTitle: 'الامتحان الوزاري النهائي',
      ministerialExamDate: getFutureDateTimeLocal(64, 7, 0),
      academicYear: 'العام الدراسي 2026 - 2027',
      honorRoll: {
        mode: 'auto',
        visible: true,
        title: 'لوحة الشرف',
        subtitle: 'أعلى 4 طلاب تلقائياً حسب معدل درجات الامتحانات المسجلة',
        entries: [],
      },
    },
  };
}
