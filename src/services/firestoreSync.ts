import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import {
  Announcement,
  AttendanceRecord,
  ChatMessage,
  GradeRecord,
  PlatformSettings,
  PlatformState,
  StudySummary,
  SummaryImage,
  UserAccount,
} from '../types';
import {
  ASSISTANT_DEFAULT_PASSWORD,
  CLEANUP_VERSION,
  OWNER_ASSISTANT_ACCOUNT,
} from '../data/seedData';
import { getTodayDateString, isOwnerAssistant } from '../utils/storage';
import { db, logFirestoreError, OperationType } from './firebase';

const CONFIG_PATH = 'platform/config';
const ACCOUNTS_COL = 'accounts';
const GRADES_COL = 'grades';
const ATTENDANCE_COL = 'attendance';
const ANNOUNCEMENTS_COL = 'announcements';
const CHAT_COL = 'chat_messages';
const SUMMARIES_COL = 'summaries';
const SUMMARY_IMAGES_COL = 'summary_images';

// Strip undefined properties recursively because Firestore rejects undefined values
function cleanValue(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map((item) => cleanValue(item));
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(val as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = cleanValue(v);
      }
    });
    return out;
  }
  return val;
}

function cleanDoc<T extends object>(obj: T): Record<string, unknown> {
  return cleanValue(obj) as Record<string, unknown>;
}

// Helper to commit arrays of operations within Firestore's 500-op batch limit
async function commitChunked(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>
): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    ops.slice(i, i + CHUNK_SIZE).forEach((apply) => apply(batch));
    await batch.commit();
  }
}

export interface SyncCallbacks {
  onConfig: (groups: string[], settings: PlatformSettings) => void;
  onAccounts: (accounts: UserAccount[]) => void;
  onGrades: (grades: GradeRecord[]) => void;
  onAttendance: (records: AttendanceRecord[]) => void;
  onAnnouncements: (announcements: Announcement[]) => void;
  onError: (info: { code?: string; message: string }) => void;
}

/**
 * Seeds Firestore once if platform/config does not yet exist.
 * Never runs inside onSnapshot.
 */
export async function ensureInitialSeed(seedState: PlatformState): Promise<void> {
  try {
    const configRef = doc(db, 'platform', 'config');
    const snap = await getDocFromServer(configRef);
    if (snap.exists()) {
      return;
    }

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    ops.push((batch) => {
      batch.set(configRef, {
        groups: seedState.groups,
        settings: cleanDoc(seedState.settings),
        cleanupVersion: CLEANUP_VERSION,
        initializedAt: new Date().toISOString(),
      });
    });

    seedState.accounts.forEach((acc) => {
      const normalized =
        acc.role === 'assistant' && !isOwnerAssistant(acc)
          ? { ...acc, password: ASSISTANT_DEFAULT_PASSWORD }
          : acc;
      ops.push((batch) => {
        batch.set(doc(db, ACCOUNTS_COL, normalized.id), cleanDoc(normalized));
      });
    });

    seedState.grades.forEach((grade) => {
      ops.push((batch) => {
        batch.set(doc(db, GRADES_COL, grade.id), cleanDoc(grade));
      });
    });

    seedState.attendance.forEach((record) => {
      ops.push((batch) => {
        batch.set(doc(db, ATTENDANCE_COL, record.id), cleanDoc(record));
      });
    });

    seedState.announcements.forEach((ann) => {
      ops.push((batch) => {
        batch.set(doc(db, ANNOUNCEMENTS_COL, ann.id), cleanDoc(ann));
      });
    });

    await commitChunked(ops);
  } catch (error) {
    const info = logFirestoreError(error, OperationType.WRITE, CONFIG_PATH);
    throw info;
  }
}

/**
 * Ensures the owner assistant account (أحمد مالك) exists in Firestore with isOwner: true,
 * and runs a one-time atomic cleanup (guarded by platform/config.cleanupVersion) to wipe
 * all students/grades/attendance/announcements and set Ahmed Malik code & password to ali1995q.
 * Safe and idempotent; never runs inside onSnapshot.
 */
export async function ensureOwnerAssistantAccount(): Promise<void> {
  try {
    const configRef = doc(db, 'platform', 'config');
    const configSnap = await getDocFromServer(configRef);
    const currentCleanupVersion = configSnap.exists()
      ? (configSnap.data() as { cleanupVersion?: string }).cleanupVersion
      : undefined;

    const accountsSnap = await getDocs(query(collection(db, ACCOUNTS_COL), limit(500)));
    const allAccounts = accountsSnap.docs.map((d) => ({
      ...(d.data() as UserAccount),
      id: d.id,
    }));
    const existingOwner = allAccounts.find((acc) => isOwnerAssistant(acc));

    // One-time global cleanup across all devices
    if (currentCleanupVersion !== CLEANUP_VERSION) {
      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

      // Delete all students
      allAccounts
        .filter((acc) => acc.role === 'student')
        .forEach((st) => {
          ops.push((batch) => batch.delete(doc(db, ACCOUNTS_COL, st.id)));
        });

      // Delete all grades, attendance, and announcements
      const colNames = [GRADES_COL, ATTENDANCE_COL, ANNOUNCEMENTS_COL];
      for (const colName of colNames) {
        const snap = await getDocs(query(collection(db, colName), limit(1500)));
        snap.docs.forEach((d) => {
          ops.push((batch) => batch.delete(d.ref));
        });
      }

      // Set Ahmed Malik code & password to ali1995q and mark as owner
      if (existingOwner) {
        ops.push((batch) =>
          batch.update(doc(db, ACCOUNTS_COL, existingOwner.id), {
            code: OWNER_ASSISTANT_ACCOUNT.code,
            password: OWNER_ASSISTANT_ACCOUNT.password,
            role: 'assistant',
            isOwner: true,
            isLocked: false,
          })
        );
      } else {
        const ownerDoc: UserAccount = {
          ...OWNER_ASSISTANT_ACCOUNT,
          createdAt: getTodayDateString(),
        };
        ops.push((batch) =>
          batch.set(doc(db, ACCOUNTS_COL, ownerDoc.id), cleanDoc(ownerDoc))
        );
      }

      // Mark cleanup done so future students & announcements are never deleted
      ops.push((batch) =>
        batch.set(
          configRef,
          {
            cleanupVersion: CLEANUP_VERSION,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        )
      );

      await commitChunked(ops);
      return;
    }

    if (existingOwner) {
      if (existingOwner.isOwner !== true) {
        await updateDoc(doc(db, ACCOUNTS_COL, existingOwner.id), {
          isOwner: true,
        });
      }
      return;
    }

    const ownerDoc: UserAccount = {
      ...OWNER_ASSISTANT_ACCOUNT,
      createdAt: getTodayDateString(),
    };
    await setDoc(doc(db, ACCOUNTS_COL, ownerDoc.id), cleanDoc(ownerDoc));
  } catch (error) {
    throw logFirestoreError(error, OperationType.WRITE, ACCOUNTS_COL);
  }
}

/**
 * Subscribes to live Firestore updates across all devices.
 */
export function subscribeToPlatformData(callbacks: SyncCallbacks): Unsubscribe {
  const handleError = (err: unknown, op: OperationType, path: string) => {
    const info = logFirestoreError(err, op, path);
    callbacks.onError({ code: info.code, message: info.error });
  };

  const unsubConfig = onSnapshot(
    doc(db, 'platform', 'config'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as {
        groups?: string[];
        settings?: PlatformSettings;
      };
      if (Array.isArray(data.groups) && data.settings) {
        callbacks.onConfig(data.groups, data.settings);
      }
    },
    (err) => handleError(err, OperationType.GET, CONFIG_PATH)
  );

  const unsubAccounts = onSnapshot(
    query(collection(db, ACCOUNTS_COL), limit(500)),
    (snap) => {
      if (snap.empty) return;
      const accounts = snap.docs.map((d) => {
        const raw = d.data() as UserAccount;
        const withId = { ...raw, id: d.id };
        if (isOwnerAssistant(withId)) {
          return {
            ...withId,
            isOwner: true,
          };
        }
        if (withId.role === 'assistant' && withId.password !== ASSISTANT_DEFAULT_PASSWORD) {
          return { ...withId, password: ASSISTANT_DEFAULT_PASSWORD };
        }
        return withId;
      });
      callbacks.onAccounts(accounts);
    },
    (err) => handleError(err, OperationType.LIST, ACCOUNTS_COL)
  );

  const unsubGrades = onSnapshot(
    query(collection(db, GRADES_COL), limit(1500)),
    (snap) => {
      const grades = snap.docs.map((d) => ({
        ...(d.data() as GradeRecord),
        id: d.id,
      }));
      callbacks.onGrades(grades);
    },
    (err) => handleError(err, OperationType.LIST, GRADES_COL)
  );

  const unsubAttendance = onSnapshot(
    query(collection(db, ATTENDANCE_COL), limit(1500)),
    (snap) => {
      const records = snap.docs.map((d) => ({
        ...(d.data() as AttendanceRecord),
        id: d.id,
      }));
      callbacks.onAttendance(records);
    },
    (err) => handleError(err, OperationType.LIST, ATTENDANCE_COL)
  );

  const unsubAnnouncements = onSnapshot(
    query(collection(db, ANNOUNCEMENTS_COL), limit(300)),
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as Announcement),
        id: d.id,
      }));
      callbacks.onAnnouncements(list);
    },
    (err) => handleError(err, OperationType.LIST, ANNOUNCEMENTS_COL)
  );

  return () => {
    unsubConfig();
    unsubAccounts();
    unsubGrades();
    unsubAttendance();
    unsubAnnouncements();
  };
}

// --- Authorization & Input Validation Guards (verify against live Firestore server record) ---
export type ActorPermissionLevel = 'owner' | 'assistant' | 'staff';

const ALLOWED_IMAGE_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const ALLOWED_AUDIO_DATA_URL_RE = /^data:audio\/[a-zA-Z0-9.+-]+(;codecs=[a-zA-Z0-9.,_-]+)?;base64,[A-Za-z0-9+/=]+$/;
const MAX_MEDIA_DATA_URL_LENGTH = 1_000_000; // safe buffer under Firestore's 1 MiB document cap
const VALID_ATTENDANCE_STATUSES = new Set(['present', 'absent', 'excused']);
const VALID_ANNOUNCEMENT_CATEGORIES = new Set(['urgent', 'exam', 'schedule', 'general']);
const VALID_CHAT_TYPES = new Set(['text', 'image', 'audio']);

function createAuthDeniedError(message: string): {
  code: string;
  error: string;
  message: string;
} {
  return {
    code: 'auth-denied',
    error: message,
    message,
  };
}

function createValidationError(message: string): {
  code: string;
  error: string;
  message: string;
} {
  return {
    code: 'invalid-input',
    error: message,
    message,
  };
}

function normalizeServerAccount(id: string, raw: UserAccount): UserAccount {
  const withId: UserAccount = { ...raw, id };
  if (isOwnerAssistant(withId)) {
    return { ...withId, role: 'assistant', isOwner: true };
  }
  return withId;
}

/**
 * Verifies the caller's live role directly from Firestore server (bypassing cache / localStorage).
 * Throws an `auth-denied` error if the account does not exist or lacks the required privilege level.
 */
export async function verifyActorPermission(
  actorId: string,
  level: ActorPermissionLevel
): Promise<UserAccount> {
  if (typeof actorId !== 'string' || !actorId.trim()) {
    throw createAuthDeniedError('الحساب غير موثق. يرجى تسجيل الدخول بحساب أستاذ أو مساعد.');
  }

  let snap;
  try {
    snap = await getDocFromServer(doc(db, ACCOUNTS_COL, actorId));
  } catch (err) {
    throw logFirestoreError(err, OperationType.GET, `${ACCOUNTS_COL}/${actorId}`);
  }

  if (!snap.exists()) {
    throw createAuthDeniedError('الحساب المستخدم غير موجود في قاعدة البيانات.');
  }

  const actor = normalizeServerAccount(snap.id, snap.data() as UserAccount);
  const actorIsOwner = isOwnerAssistant(actor);
  const actorIsAssistant = actor.role === 'assistant';
  const actorIsStaff = actor.role === 'teacher' || actor.role === 'assistant';

  if (level === 'owner' && !(actorIsAssistant && actorIsOwner)) {
    throw createAuthDeniedError('هذه العملية محصورة بالمساعد المالك (أحمد مالك) فقط.');
  }
  if (level === 'assistant' && !actorIsAssistant) {
    throw createAuthDeniedError('هذه العملية محصورة بحساب المساعدين فقط.');
  }
  if (level === 'staff' && !actorIsStaff) {
    throw createAuthDeniedError('هذه العملية محصورة بحساب الأستاذ أو المساعدين فقط.');
  }

  return actor;
}

function assertNonEmptyString(val: unknown, label: string, maxLen = 400): string {
  if (typeof val !== 'string' || !val.trim()) {
    throw createValidationError(`حقل (${label}) مطلوب ولا يمكن أن يكون فارغاً.`);
  }
  const trimmed = val.trim();
  if (trimmed.length > maxLen) {
    throw createValidationError(`تجاوز حقل (${label}) الحد الأقصى المسموح.`);
  }
  return trimmed;
}

function assertValidGrade(grade: GradeRecord): void {
  assertNonEmptyString(grade.id, 'معرّف الدرجة', 120);
  assertNonEmptyString(grade.studentId, 'معرّف الطالب', 120);
  assertNonEmptyString(grade.examName, 'اسم الامتحان', 180);
  assertNonEmptyString(grade.date, 'التاريخ', 40);
  if (
    typeof grade.maxScore !== 'number' ||
    !Number.isFinite(grade.maxScore) ||
    grade.maxScore <= 0 ||
    grade.maxScore > 1000
  ) {
    throw createValidationError('الدرجة العظمى غير صالحة.');
  }
  if (
    typeof grade.score !== 'number' ||
    !Number.isFinite(grade.score) ||
    grade.score < 0 ||
    grade.score > grade.maxScore
  ) {
    throw createValidationError('درجة الطالب يجب أن تكون بين 0 والدرجة العظمى.');
  }
}

function assertValidAttendance(record: AttendanceRecord): void {
  assertNonEmptyString(record.id, 'معرّف السجل', 120);
  assertNonEmptyString(record.studentId, 'معرّف الطالب', 120);
  assertNonEmptyString(record.date, 'التاريخ', 40);
  if (!VALID_ATTENDANCE_STATUSES.has(record.status)) {
    throw createValidationError('حالة الحضور غير صالحة.');
  }
}

function assertValidAnnouncement(ann: Announcement): void {
  assertNonEmptyString(ann.id, 'معرّف التبليغ', 120);
  assertNonEmptyString(ann.title, 'عنوان التبليغ', 200);
  assertNonEmptyString(ann.body, 'نص التبليغ', 3000);
  assertNonEmptyString(ann.targetGroup, 'الفئة المستهدفة', 120);
  if (!VALID_ANNOUNCEMENT_CATEGORIES.has(ann.category)) {
    throw createValidationError('تصنيف التبليغ غير صالح.');
  }
}

function assertSafeDataUrl(dataUrl: unknown, kind: 'image' | 'audio'): string {
  if (typeof dataUrl !== 'string' || dataUrl.length === 0) {
    throw createValidationError(
      kind === 'image' ? 'بيانات الصورة غير صالحة.' : 'بيانات التسجيل الصوتي غير صالحة.'
    );
  }
  if (dataUrl.length > MAX_MEDIA_DATA_URL_LENGTH) {
    throw createValidationError(
      kind === 'image'
        ? 'حجم الصورة يتجاوز الحد المسموح للحفظ في قاعدة البيانات.'
        : 'حجم التسجيل الصوتي يتجاوز الحد المسموح للحفظ في قاعدة البيانات.'
    );
  }
  const regex = kind === 'image' ? ALLOWED_IMAGE_DATA_URL_RE : ALLOWED_AUDIO_DATA_URL_RE;
  if (!regex.test(dataUrl)) {
    throw createValidationError(
      kind === 'image'
        ? 'صيغة الصورة غير مدعومة أو غير آمنة.'
        : 'صيغة التسجيل الصوتي غير مدعومة أو غير آمنة.'
    );
  }
  return dataUrl;
}

// --- Direct Server Read for Fresh Login Lock Verification ---
export async function fetchAccountById(
  accountId: string
): Promise<UserAccount | null> {
  try {
    const snap = await getDocFromServer(doc(db, ACCOUNTS_COL, accountId));
    if (!snap.exists()) return null;
    const raw = snap.data() as UserAccount;
    const withId = normalizeServerAccount(snap.id, raw);
    if (withId.role === 'assistant' && !isOwnerAssistant(withId)) {
      return { ...withId, password: ASSISTANT_DEFAULT_PASSWORD };
    }
    return withId;
  } catch (err) {
    logFirestoreError(err, OperationType.GET, `${ACCOUNTS_COL}/${accountId}`);
    return null;
  }
}

/**
 * Self-lock executed exclusively when a student signs in on an unlocked account.
 * Refuses to modify any non-student account or re-lock an already locked account.
 */
export async function fsLockStudentSelfOnLogin(
  studentId: string,
  lastLoginAt: string
): Promise<void> {
  const path = `${ACCOUNTS_COL}/${studentId}`;
  try {
    const snap = await getDocFromServer(doc(db, ACCOUNTS_COL, studentId));
    if (!snap.exists()) {
      throw createAuthDeniedError('حساب الطالب غير موجود.');
    }
    const target = normalizeServerAccount(snap.id, snap.data() as UserAccount);
    if (target.role !== 'student') {
      throw createAuthDeniedError('هذا الإجراء مخصص لحسابات الطلبة فقط.');
    }
    if (target.isLocked) {
      throw createAuthDeniedError('هذا الحساب مقفل مسبقاً.');
    }
    await updateDoc(doc(db, ACCOUNTS_COL, studentId), {
      isLocked: true,
      lastLoginAt,
    });
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'auth-denied') {
      throw err;
    }
    throw logFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Updates only lastLoginAt for a verified teacher or assistant account.
 */
export async function fsRecordStaffLogin(
  staffId: string,
  lastLoginAt: string
): Promise<void> {
  const actor = await verifyActorPermission(staffId, 'staff');
  const path = `${ACCOUNTS_COL}/${actor.id}`;
  try {
    await updateDoc(doc(db, ACCOUNTS_COL, actor.id), {
      lastLoginAt,
    });
  } catch (err) {
    throw logFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Mutations (Every mutation verifies live actor role in Firestore before writing) ---
export async function fsSaveConfig(
  actorId: string,
  groups: string[],
  settings: PlatformSettings,
  scope: 'owner' | 'assistant' = 'owner'
): Promise<void> {
  await verifyActorPermission(actorId, scope);
  try {
    const configRef = doc(db, 'platform', 'config');
    if (scope === 'assistant') {
      // Preserve server groups & honorRoll so regular assistants can only modify ticker/exam settings
      const currentSnap = await getDocFromServer(configRef);
      const currentData = currentSnap.exists()
        ? (currentSnap.data() as { groups?: string[]; settings?: PlatformSettings })
        : {};
      const mergedSettings: PlatformSettings = {
        ...settings,
        honorRoll: currentData.settings?.honorRoll,
      };
      await setDoc(
        configRef,
        {
          groups: Array.isArray(currentData.groups) ? currentData.groups : groups,
          settings: cleanDoc(mergedSettings),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      return;
    }

    await setDoc(
      configRef,
      {
        groups,
        settings: cleanDoc(settings),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, CONFIG_PATH);
  }
}

export async function fsUpsertAccount(
  actorId: string,
  account: UserAccount
): Promise<void> {
  await verifyActorPermission(actorId, 'owner');
  assertNonEmptyString(account.id, 'معرّف الحساب', 120);
  assertNonEmptyString(account.code, 'الكود', 80);
  assertNonEmptyString(account.name, 'الاسم', 150);
  assertNonEmptyString(account.password, 'كلمة المرور', 120);

  const normalized: UserAccount = isOwnerAssistant(account)
    ? { ...account, role: 'assistant', isOwner: true }
    : account.role === 'assistant'
    ? { ...account, password: ASSISTANT_DEFAULT_PASSWORD, isOwner: false }
    : { ...account, isOwner: false };

  const path = `${ACCOUNTS_COL}/${normalized.id}`;
  try {
    await setDoc(doc(db, ACCOUNTS_COL, normalized.id), cleanDoc(normalized));
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsUpdateAccountLock(
  actorId: string,
  accountId: string,
  isLocked: boolean
): Promise<void> {
  await verifyActorPermission(actorId, 'assistant');
  const path = `${ACCOUNTS_COL}/${accountId}`;
  try {
    const targetSnap = await getDocFromServer(doc(db, ACCOUNTS_COL, accountId));
    if (!targetSnap.exists()) {
      throw createAuthDeniedError('الحساب المطلوب غير موجود.');
    }
    const target = normalizeServerAccount(targetSnap.id, targetSnap.data() as UserAccount);
    if (target.role !== 'student') {
      throw createAuthDeniedError('لا يمكن قفل أو فك قفل حسابات الإدارة من هذا الإجراء.');
    }
    await updateDoc(doc(db, ACCOUNTS_COL, accountId), { isLocked: Boolean(isLocked) });
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'auth-denied') {
      throw err;
    }
    throw logFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fsUnlockAllAccounts(
  actorId: string,
  studentIds: string[]
): Promise<void> {
  await verifyActorPermission(actorId, 'assistant');
  if (studentIds.length === 0) return;
  try {
    const targetSet = new Set(studentIds);
    const snap = await getDocs(query(collection(db, ACCOUNTS_COL), limit(500)));
    const verifiedStudentIds = snap.docs
      .filter((d) => targetSet.has(d.id) && (d.data() as UserAccount).role === 'student')
      .map((d) => d.id);
    if (verifiedStudentIds.length === 0) return;
    const ops = verifiedStudentIds.map(
      (id) => (batch: ReturnType<typeof writeBatch>) => {
        batch.update(doc(db, ACCOUNTS_COL, id), { isLocked: false });
      }
    );
    await commitChunked(ops);
  } catch (err) {
    throw logFirestoreError(err, OperationType.UPDATE, ACCOUNTS_COL);
  }
}

export async function fsDeleteAccountAndRecords(
  actorId: string,
  accountId: string,
  gradeIds: string[],
  attendanceIds: string[]
): Promise<void> {
  const actor = await verifyActorPermission(actorId, 'owner');
  if (accountId === actor.id) {
    throw createAuthDeniedError('لا يمكن حذف حساب المساعد المالك.');
  }
  const targetSnap = await getDocFromServer(doc(db, ACCOUNTS_COL, accountId));
  if (targetSnap.exists() && isOwnerAssistant(normalizeServerAccount(targetSnap.id, targetSnap.data() as UserAccount))) {
    throw createAuthDeniedError('لا يمكن حذف حساب المساعد المالك.');
  }
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    ops.push((batch) => batch.delete(doc(db, ACCOUNTS_COL, accountId)));
    gradeIds.forEach((id) =>
      ops.push((batch) => batch.delete(doc(db, GRADES_COL, id)))
    );
    attendanceIds.forEach((id) =>
      ops.push((batch) => batch.delete(doc(db, ATTENDANCE_COL, id)))
    );
    await commitChunked(ops);
  } catch (err) {
    throw logFirestoreError(err, OperationType.DELETE, `${ACCOUNTS_COL}/${accountId}`);
  }
}

export async function fsDeleteMultipleAccountsAndRecords(
  actorId: string,
  accountIds: string[],
  gradeIds: string[],
  attendanceIds: string[]
): Promise<void> {
  const actor = await verifyActorPermission(actorId, 'owner');
  if (accountIds.length === 0) return;
  try {
    const requestedSet = new Set(accountIds);
    const snap = await getDocs(query(collection(db, ACCOUNTS_COL), limit(500)));
    const safeIds = snap.docs
      .filter((d) => {
        if (!requestedSet.has(d.id)) return false;
        if (d.id === actor.id) return false;
        return !isOwnerAssistant(normalizeServerAccount(d.id, d.data() as UserAccount));
      })
      .map((d) => d.id);
    if (safeIds.length === 0) return;

    const safeIdSet = new Set(safeIds);
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    safeIds.forEach((id) =>
      ops.push((batch) => batch.delete(doc(db, ACCOUNTS_COL, id)))
    );
    gradeIds.forEach((id) => {
      if (safeIdSet.size > 0) {
        ops.push((batch) => batch.delete(doc(db, GRADES_COL, id)));
      }
    });
    attendanceIds.forEach((id) => {
      if (safeIdSet.size > 0) {
        ops.push((batch) => batch.delete(doc(db, ATTENDANCE_COL, id)));
      }
    });
    await commitChunked(ops);
  } catch (err) {
    throw logFirestoreError(err, OperationType.DELETE, ACCOUNTS_COL);
  }
}

export async function fsRenameGroupBatch(
  actorId: string,
  updatedGroups: string[],
  settings: PlatformSettings,
  newName: string,
  studentIds: string[],
  announcementIds: string[]
): Promise<void> {
  await verifyActorPermission(actorId, 'owner');
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    ops.push((batch) =>
      batch.set(
        doc(db, 'platform', 'config'),
        { groups: updatedGroups, settings: cleanDoc(settings), updatedAt: new Date().toISOString() },
        { merge: true }
      )
    );
    studentIds.forEach((id) =>
      ops.push((batch) => batch.update(doc(db, ACCOUNTS_COL, id), { group: newName }))
    );
    announcementIds.forEach((id) =>
      ops.push((batch) =>
        batch.update(doc(db, ANNOUNCEMENTS_COL, id), { targetGroup: newName })
      )
    );
    await commitChunked(ops);
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, CONFIG_PATH);
  }
}

export async function fsDeleteGroupBatch(
  actorId: string,
  updatedGroups: string[],
  settings: PlatformSettings,
  studentIdsToMove: string[],
  fallbackGroup: string | undefined
): Promise<void> {
  await verifyActorPermission(actorId, 'owner');
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    ops.push((batch) =>
      batch.set(
        doc(db, 'platform', 'config'),
        { groups: updatedGroups, settings: cleanDoc(settings), updatedAt: new Date().toISOString() },
        { merge: true }
      )
    );
    if (fallbackGroup) {
      studentIdsToMove.forEach((id) =>
        ops.push((batch) =>
          batch.update(doc(db, ACCOUNTS_COL, id), { group: fallbackGroup })
        )
      );
    }
    await commitChunked(ops);
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, CONFIG_PATH);
  }
}

export async function fsUpsertGrade(
  actorId: string,
  grade: GradeRecord
): Promise<void> {
  await verifyActorPermission(actorId, 'assistant');
  assertValidGrade(grade);
  const path = `${GRADES_COL}/${grade.id}`;
  try {
    await setDoc(doc(db, GRADES_COL, grade.id), cleanDoc(grade));
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsDeleteGrade(
  actorId: string,
  gradeId: string
): Promise<void> {
  await verifyActorPermission(actorId, 'assistant');
  assertNonEmptyString(gradeId, 'معرّف الدرجة', 120);
  const path = `${GRADES_COL}/${gradeId}`;
  try {
    await deleteDoc(doc(db, GRADES_COL, gradeId));
  } catch (err) {
    throw logFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fsUpsertGradesBatch(
  actorId: string,
  grades: GradeRecord[],
  announcement?: Announcement
): Promise<void> {
  const actor = await verifyActorPermission(actorId, 'assistant');
  grades.forEach((g) => assertValidGrade(g));
  const verifiedAnnouncement: Announcement | undefined = announcement
    ? {
        ...announcement,
        authorId: actor.id,
        authorName: actor.name,
        authorRole: actor.role,
      }
    : undefined;
  if (verifiedAnnouncement) {
    assertValidAnnouncement(verifiedAnnouncement);
  }
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    grades.forEach((g) => {
      ops.push((batch) => batch.set(doc(db, GRADES_COL, g.id), cleanDoc(g)));
    });
    if (verifiedAnnouncement) {
      ops.push((batch) =>
        batch.set(
          doc(db, ANNOUNCEMENTS_COL, verifiedAnnouncement.id),
          cleanDoc(verifiedAnnouncement)
        )
      );
    }
    await commitChunked(ops);
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, GRADES_COL);
  }
}

export async function fsDeleteGradesBatch(
  actorId: string,
  gradeIds: string[]
): Promise<void> {
  await verifyActorPermission(actorId, 'assistant');
  if (gradeIds.length === 0) return;
  try {
    const ops = gradeIds.map(
      (id) => (batch: ReturnType<typeof writeBatch>) => {
        batch.delete(doc(db, GRADES_COL, id));
      }
    );
    await commitChunked(ops);
  } catch (err) {
    throw logFirestoreError(err, OperationType.DELETE, GRADES_COL);
  }
}

export async function fsUpsertAttendance(
  actorId: string,
  record: AttendanceRecord
): Promise<void> {
  await verifyActorPermission(actorId, 'assistant');
  assertValidAttendance(record);
  const path = `${ATTENDANCE_COL}/${record.id}`;
  try {
    await setDoc(doc(db, ATTENDANCE_COL, record.id), cleanDoc(record));
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsDeleteAttendance(
  actorId: string,
  recordId: string
): Promise<void> {
  await verifyActorPermission(actorId, 'assistant');
  assertNonEmptyString(recordId, 'معرّف السجل', 120);
  const path = `${ATTENDANCE_COL}/${recordId}`;
  try {
    await deleteDoc(doc(db, ATTENDANCE_COL, recordId));
  } catch (err) {
    throw logFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fsUpsertAnnouncement(
  actorId: string,
  ann: Announcement
): Promise<void> {
  const actor = await verifyActorPermission(actorId, 'staff');
  const verifiedAnn: Announcement = {
    ...ann,
    authorId: actor.id,
    authorName: actor.name,
    authorRole: actor.role,
  };
  assertValidAnnouncement(verifiedAnn);
  const path = `${ANNOUNCEMENTS_COL}/${verifiedAnn.id}`;
  try {
    await setDoc(doc(db, ANNOUNCEMENTS_COL, verifiedAnn.id), cleanDoc(verifiedAnn));
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsDeleteAnnouncement(
  actorId: string,
  annId: string
): Promise<void> {
  const actor = await verifyActorPermission(actorId, 'staff');
  assertNonEmptyString(annId, 'معرّف التبليغ', 120);
  const path = `${ANNOUNCEMENTS_COL}/${annId}`;
  try {
    const snap = await getDocFromServer(doc(db, ANNOUNCEMENTS_COL, annId));
    if (!snap.exists()) return;
    const existing = snap.data() as Announcement;
    const isOwnByTeacher =
      actor.role === 'teacher' &&
      ((existing.authorId && existing.authorId === actor.id) ||
        (!existing.authorId && existing.authorName === actor.name));
    if (actor.role !== 'assistant' && !isOwnByTeacher) {
      throw createAuthDeniedError('لا يمكنك حذف تبليغ قام بنشره مستخدم آخر.');
    }
    await deleteDoc(doc(db, ANNOUNCEMENTS_COL, annId));
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'auth-denied') {
      throw err;
    }
    throw logFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Replaces remote Firestore collections with fresh seed data (owner assistant only).
 */
export async function fsResetAllData(
  actorId: string,
  seedState: PlatformState
): Promise<void> {
  await verifyActorPermission(actorId, 'owner');
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    const colNames = [ACCOUNTS_COL, GRADES_COL, ATTENDANCE_COL, ANNOUNCEMENTS_COL];
    for (const colName of colNames) {
      const snap = await getDocs(query(collection(db, colName), limit(1500)));
      snap.docs.forEach((d) => {
        ops.push((batch) => batch.delete(d.ref));
      });
    }

    ops.push((batch) =>
      batch.set(doc(db, 'platform', 'config'), {
        groups: seedState.groups,
        settings: cleanDoc(seedState.settings),
        cleanupVersion: CLEANUP_VERSION,
        initializedAt: new Date().toISOString(),
      })
    );

    seedState.accounts.forEach((acc) => {
      const normalized =
        acc.role === 'assistant' && !isOwnerAssistant(acc)
          ? { ...acc, password: ASSISTANT_DEFAULT_PASSWORD }
          : acc;
      ops.push((batch) =>
        batch.set(doc(db, ACCOUNTS_COL, normalized.id), cleanDoc(normalized))
      );
    });
    seedState.grades.forEach((g) => {
      ops.push((batch) => batch.set(doc(db, GRADES_COL, g.id), cleanDoc(g)));
    });
    seedState.attendance.forEach((r) => {
      ops.push((batch) => batch.set(doc(db, ATTENDANCE_COL, r.id), cleanDoc(r)));
    });
    seedState.announcements.forEach((a) => {
      ops.push((batch) =>
        batch.set(doc(db, ANNOUNCEMENTS_COL, a.id), cleanDoc(a))
      );
    });

    await commitChunked(ops);
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, 'platform/reset');
  }
}

// --- Real-Time Staff Chat (Assistants Group & Direct Teacher Messaging) ---
export function subscribeToChatMessages(
  onMessages: (messages: ChatMessage[]) => void,
  onError: (info: { code?: string; message: string }) => void
): Unsubscribe {
  const q = query(
    collection(db, CHAT_COL),
    orderBy('createdAt', 'desc'),
    limit(250)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          ...(d.data() as ChatMessage),
          id: d.id,
        }))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onMessages(list);
    },
    (err) => {
      const info = logFirestoreError(err, OperationType.LIST, CHAT_COL);
      onError({ code: info.code, message: info.error });
    }
  );
}

export async function fsSendChatMessage(
  actorId: string,
  message: ChatMessage
): Promise<void> {
  const actor = await verifyActorPermission(actorId, 'staff');
  assertNonEmptyString(message.id, 'معرّف الرسالة', 120);
  assertNonEmptyString(message.roomId, 'غرفة المحادثة', 160);
  if (!VALID_CHAT_TYPES.has(message.type)) {
    throw createValidationError('نوع الرسالة غير صالح.');
  }

  const verifiedMessage: ChatMessage = {
    ...message,
    senderId: actor.id,
    senderName: actor.name,
    senderRole: actor.role,
    senderIsOwner: isOwnerAssistant(actor) ? true : undefined,
  };

  if (verifiedMessage.type === 'text') {
    verifiedMessage.text = assertNonEmptyString(verifiedMessage.text, 'نص الرسالة', 2000);
  }
  if (verifiedMessage.imageData !== undefined) {
    verifiedMessage.imageData = assertSafeDataUrl(verifiedMessage.imageData, 'image');
  }
  if (verifiedMessage.audioData !== undefined) {
    verifiedMessage.audioData = assertSafeDataUrl(verifiedMessage.audioData, 'audio');
  }

  const path = `${CHAT_COL}/${verifiedMessage.id}`;
  try {
    await setDoc(doc(db, CHAT_COL, verifiedMessage.id), cleanDoc(verifiedMessage));
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsDeleteChatMessage(
  actorId: string,
  messageId: string
): Promise<void> {
  const actor = await verifyActorPermission(actorId, 'staff');
  assertNonEmptyString(messageId, 'معرّف الرسالة', 120);
  const path = `${CHAT_COL}/${messageId}`;
  try {
    const snap = await getDocFromServer(doc(db, CHAT_COL, messageId));
    if (!snap.exists()) return;
    const existing = snap.data() as ChatMessage;
    if (existing.senderId !== actor.id && !isOwnerAssistant(actor)) {
      throw createAuthDeniedError('لا يمكنك حذف رسالة أرسلها عضو آخر.');
    }
    await deleteDoc(doc(db, CHAT_COL, messageId));
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'auth-denied') {
      throw err;
    }
    throw logFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Real-Time Study Summaries & Multi-Image Storage (over existing Firestore DB) ---
export function subscribeToSummaries(
  onSummaries: (summaries: StudySummary[]) => void,
  onError: (info: { code?: string; message: string }) => void
): Unsubscribe {
  const q = query(
    collection(db, SUMMARIES_COL),
    orderBy('createdAt', 'desc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          ...(d.data() as StudySummary),
          id: d.id,
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onSummaries(list);
    },
    (err) => {
      const info = logFirestoreError(err, OperationType.LIST, SUMMARIES_COL);
      onError({ code: info.code, message: info.error });
    }
  );
}

export function subscribeToSummaryImages(
  onImages: (images: SummaryImage[]) => void,
  onError: (info: { code?: string; message: string }) => void
): Unsubscribe {
  const q = query(collection(db, SUMMARY_IMAGES_COL), limit(600));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as SummaryImage),
        id: d.id,
      }));
      onImages(list);
    },
    (err) => {
      const info = logFirestoreError(err, OperationType.LIST, SUMMARY_IMAGES_COL);
      onError({ code: info.code, message: info.error });
    }
  );
}

export async function fsSaveSummaryWithImages(
  actorId: string,
  summary: StudySummary,
  imagesToUpsert: SummaryImage[],
  imageIdsToDelete: string[]
): Promise<void> {
  const actor = await verifyActorPermission(actorId, 'staff');
  assertNonEmptyString(summary.id, 'معرّف الملخص', 120);
  const cleanTitle = assertNonEmptyString(summary.title, 'عنوان الملخص', 200);
  const cleanChapter = assertNonEmptyString(summary.chapter, 'الفصل أو المادة', 160);

  if (imagesToUpsert.length === 0) {
    throw createValidationError('يجب إرفاق صورة واحدة على الأقل للملخص.');
  }

  const verifiedImages = imagesToUpsert.map((img, idx) => ({
    ...img,
    summaryId: summary.id,
    order: typeof img.order === 'number' && Number.isFinite(img.order) ? img.order : idx,
    dataUrl: assertSafeDataUrl(img.dataUrl, 'image'),
    fileName: typeof img.fileName === 'string' ? img.fileName.slice(0, 180) : `image-${idx + 1}.jpg`,
  }));

  try {
    const existingSnap = await getDocFromServer(doc(db, SUMMARIES_COL, summary.id));
    const existing = existingSnap.exists() ? (existingSnap.data() as StudySummary) : undefined;
    const verifiedSummary: StudySummary = {
      ...summary,
      title: cleanTitle,
      chapter: cleanChapter,
      imageIds: verifiedImages.map((img) => img.id),
      authorId: existing ? existing.authorId : actor.id,
      authorName: existing ? existing.authorName : actor.name,
      authorRole: existing ? existing.authorRole : actor.role,
    };

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    ops.push((batch) =>
      batch.set(doc(db, SUMMARIES_COL, verifiedSummary.id), cleanDoc(verifiedSummary))
    );
    verifiedImages.forEach((img) => {
      ops.push((batch) =>
        batch.set(doc(db, SUMMARY_IMAGES_COL, img.id), cleanDoc(img))
      );
    });
    imageIdsToDelete.forEach((imgId) => {
      ops.push((batch) =>
        batch.delete(doc(db, SUMMARY_IMAGES_COL, imgId))
      );
    });
    await commitChunked(ops);
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, `${SUMMARIES_COL}/${summary.id}`);
  }
}

export async function fsDeleteSummaryWithImages(
  actorId: string,
  summaryId: string,
  imageIds: string[]
): Promise<void> {
  await verifyActorPermission(actorId, 'staff');
  assertNonEmptyString(summaryId, 'معرّف الملخص', 120);
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    ops.push((batch) => batch.delete(doc(db, SUMMARIES_COL, summaryId)));
    imageIds.forEach((imgId) => {
      ops.push((batch) =>
        batch.delete(doc(db, SUMMARY_IMAGES_COL, imgId))
      );
    });
    await commitChunked(ops);
  } catch (err) {
    throw logFirestoreError(err, OperationType.DELETE, `${SUMMARIES_COL}/${summaryId}`);
  }
}


