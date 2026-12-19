import { ChatMessage, UserAccount } from '../types';
import { getAccountRoleLabel } from './storage';

export const ASSISTANTS_GROUP_ROOM_ID = 'assistants_group';
export const MAX_IMAGE_DATA_URL_LENGTH = 680_000; // ~500KB binary, safely under 1MiB Firestore limit
export const MAX_AUDIO_DATA_URL_LENGTH = 760_000; // ~560KB binary, safely under 1MiB Firestore limit
export const MAX_AUDIO_DURATION_SECONDS = 90;

export interface ChatRoomInfo {
  id: string;
  kind: 'group' | 'direct';
  title: string;
  subtitle: string;
  peer?: UserAccount;
}

export function getDirectRoomId(userIdA: string, userIdB: string): string {
  const [first, second] = [userIdA, userIdB].sort();
  return `dm_${first}__${second}`;
}

export function buildChatRoomsForUser(
  currentUser: UserAccount,
  accounts: UserAccount[]
): ChatRoomInfo[] {
  const rooms: ChatRoomInfo[] = [
    {
      id: ASSISTANTS_GROUP_ROOM_ID,
      kind: 'group',
      title: 'غرفة المساعدين الجماعية',
      subtitle: 'تواصل فوري بين جميع المساعدين والإدارة',
    },
  ];

  const isTeacher = currentUser.role === 'teacher';
  const teachers = accounts.filter(
    (a) => a.role === 'teacher' && a.id !== currentUser.id
  );
  const assistants = accounts.filter(
    (a) => a.role === 'assistant' && a.id !== currentUser.id
  );

  if (isTeacher) {
    // Teacher sees direct conversation with every assistant
    assistants
      .sort((a, b) => Number(Boolean(b.isOwner)) - Number(Boolean(a.isOwner)))
      .forEach((asst) => {
        rooms.push({
          id: getDirectRoomId(currentUser.id, asst.id),
          kind: 'direct',
          title: asst.name,
          subtitle: getAccountRoleLabel(asst),
          peer: asst,
        });
      });
  } else {
    // Assistants see direct conversations with the teacher(s) first
    teachers.forEach((teacher) => {
      rooms.push({
        id: getDirectRoomId(currentUser.id, teacher.id),
        kind: 'direct',
        title: teacher.name,
        subtitle: 'مراسلة الأستاذ مباشرة',
        peer: teacher,
      });
    });

    // Then direct conversations with fellow assistants
    assistants
      .sort((a, b) => Number(Boolean(b.isOwner)) - Number(Boolean(a.isOwner)))
      .forEach((asst) => {
        rooms.push({
          id: getDirectRoomId(currentUser.id, asst.id),
          kind: 'direct',
          title: asst.name,
          subtitle: getAccountRoleLabel(asst),
          peer: asst,
        });
      });
  }

  return rooms;
}

export function getAccessibleRoomIds(
  currentUser: UserAccount,
  accounts: UserAccount[]
): Set<string> {
  return new Set(buildChatRoomsForUser(currentUser, accounts).map((r) => r.id));
}

export function countUnreadForRoom(
  messages: ChatMessage[],
  roomId: string,
  currentUserId: string,
  lastReadAt: string | undefined
): number {
  const cutoff = lastReadAt || '';
  return messages.reduce((count, msg) => {
    if (
      msg.roomId === roomId &&
      msg.senderId !== currentUserId &&
      msg.createdAt > cutoff
    ) {
      return count + 1;
    }
    return count;
  }, 0);
}

// --- Read-state & sound preference persistence (per-device) ---
export function loadChatReadMap(userId: string): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(`alaa_chat_read_${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveChatReadMap(
  userId: string,
  map: Record<string, string>
): void {
  try {
    window.localStorage.setItem(`alaa_chat_read_${userId}`, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function loadChatMuted(): boolean {
  try {
    return window.localStorage.getItem('alaa_chat_muted') === '1';
  } catch {
    return false;
  }
}

export function saveChatMuted(muted: boolean): void {
  try {
    window.localStorage.setItem('alaa_chat_muted', muted ? '1' : '0');
  } catch {
    // ignore
  }
}

// --- Gentle Web Audio Notification Chime (no external audio assets needed) ---
let sharedAudioCtx: AudioContext | null = null;

export function playNotificationChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }

    const now = sharedAudioCtx.currentTime;
    const notes = [
      { freq: 587.33, start: 0, dur: 0.16, gain: 0.06 }, // D5
      { freq: 880.0, start: 0.1, dur: 0.24, gain: 0.05 }, // A5
    ];

    notes.forEach(({ freq, start, dur, gain }) => {
      if (!sharedAudioCtx) return;
      const osc = sharedAudioCtx.createOscillator();
      const g = sharedAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);

      g.gain.setValueAtTime(0.0001, now + start);
      g.gain.exponentialRampToValueAtTime(gain, now + start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

      osc.connect(g);
      g.connect(sharedAudioCtx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });
  } catch {
    // ignore autoplay / audio errors gracefully
  }
}

// --- Client-side Image Compression for Instant Firestore Sync ---
export async function compressImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('يرجى اختيار ملف صورة صالح (JPG أو PNG أو WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذرت قراءة الصورة المحددة.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('ملف الصورة تالف أو غير مدعوم.'));
    el.src = rawDataUrl;
  });

  const maxSideAttempts = [1024, 800, 640];
  const qualityAttempts = [0.74, 0.58, 0.44, 0.34];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('المتصفح لا يدعم معالجة الصور.');
  }

  for (const maxSide of maxSideAttempts) {
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    ctx.fillStyle = '#090D14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    for (const q of qualityAttempts) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      if (candidate.length <= MAX_IMAGE_DATA_URL_LENGTH) {
        return candidate;
      }
    }
  }

  throw new Error('حجم الصورة كبير جداً بعد الضغط. يرجى اختيار صورة أصغر.');
}

// --- Audio Recording Helpers ---
export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذر تحويل التسجيل الصوتي.'));
    reader.readAsDataURL(blob);
  });
}

// --- Date & Time Formatters ---
export function formatChatTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('ar-IQ', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

export function formatChatDayLabel(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    const sameDay = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();

    if (sameDay(d, today)) return 'اليوم';
    if (sameDay(d, yesterday)) return 'أمس';
    return d.toLocaleDateString('ar-IQ', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export function formatAudioDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function getSenderBadgeText(role: ChatMessage['senderRole'], isOwner?: boolean): string {
  if (role === 'teacher') return 'الأستاذ';
  if (isOwner) return 'المساعد المالك';
  return 'مساعد';
}
