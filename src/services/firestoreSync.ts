import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import {
  Announcement,
  AttendanceRecord,
  GradeRecord,
  PlatformSettings,
  PlatformState,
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

// --- Direct Server Read for Fresh Login Lock Verification ---
export async function fetchAccountById(
  accountId: string
): Promise<UserAccount | null> {
  try {
    const snap = await getDocFromServer(doc(db, ACCOUNTS_COL, accountId));
    if (!snap.exists()) return null;
    const raw = snap.data() as UserAccount;
    const withId = { ...raw, id: snap.id };
    if (isOwnerAssistant(withId)) {
      return {
        ...withId,
        isOwner: true,
      };
    }
    if (withId.role === 'assistant') {
      return { ...withId, password: ASSISTANT_DEFAULT_PASSWORD };
    }
    return withId;
  } catch (err) {
    logFirestoreError(err, OperationType.GET, `${ACCOUNTS_COL}/${accountId}`);
    return null;
  }
}

// --- Mutations ---
export async function fsSaveConfig(
  groups: string[],
  settings: PlatformSettings
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'platform', 'config'),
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

export async function fsUpsertAccount(account: UserAccount): Promise<void> {
  const path = `${ACCOUNTS_COL}/${account.id}`;
  try {
    await setDoc(doc(db, ACCOUNTS_COL, account.id), cleanDoc(account));
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsUpdateAccountFields(
  accountId: string,
  fields: Partial<UserAccount>
): Promise<void> {
  const path = `${ACCOUNTS_COL}/${accountId}`;
  try {
    await updateDoc(doc(db, ACCOUNTS_COL, accountId), cleanDoc(fields));
  } catch (err) {
    throw logFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fsUnlockAllAccounts(studentIds: string[]): Promise<void> {
  if (studentIds.length === 0) return;
  try {
    const ops = studentIds.map(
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
  accountId: string,
  gradeIds: string[],
  attendanceIds: string[]
): Promise<void> {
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
  accountIds: string[],
  gradeIds: string[],
  attendanceIds: string[]
): Promise<void> {
  if (accountIds.length === 0) return;
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    accountIds.forEach((id) =>
      ops.push((batch) => batch.delete(doc(db, ACCOUNTS_COL, id)))
    );
    gradeIds.forEach((id) =>
      ops.push((batch) => batch.delete(doc(db, GRADES_COL, id)))
    );
    attendanceIds.forEach((id) =>
      ops.push((batch) => batch.delete(doc(db, ATTENDANCE_COL, id)))
    );
    await commitChunked(ops);
  } catch (err) {
    throw logFirestoreError(err, OperationType.DELETE, ACCOUNTS_COL);
  }
}

export async function fsRenameGroupBatch(
  updatedGroups: string[],
  settings: PlatformSettings,
  newName: string,
  studentIds: string[],
  announcementIds: string[]
): Promise<void> {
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
  updatedGroups: string[],
  settings: PlatformSettings,
  studentIdsToMove: string[],
  fallbackGroup: string | undefined
): Promise<void> {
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

export async function fsUpsertGrade(grade: GradeRecord): Promise<void> {
  const path = `${GRADES_COL}/${grade.id}`;
  try {
    await setDoc(doc(db, GRADES_COL, grade.id), cleanDoc(grade));
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsDeleteGrade(gradeId: string): Promise<void> {
  const path = `${GRADES_COL}/${gradeId}`;
  try {
    await deleteDoc(doc(db, GRADES_COL, gradeId));
  } catch (err) {
    throw logFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fsUpsertGradesBatch(
  grades: GradeRecord[],
  announcement?: Announcement
): Promise<void> {
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    grades.forEach((g) => {
      ops.push((batch) => batch.set(doc(db, GRADES_COL, g.id), cleanDoc(g)));
    });
    if (announcement) {
      ops.push((batch) =>
        batch.set(doc(db, ANNOUNCEMENTS_COL, announcement.id), cleanDoc(announcement))
      );
    }
    await commitChunked(ops);
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, GRADES_COL);
  }
}

export async function fsDeleteGradesBatch(gradeIds: string[]): Promise<void> {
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

export async function fsUpsertAttendance(record: AttendanceRecord): Promise<void> {
  const path = `${ATTENDANCE_COL}/${record.id}`;
  try {
    await setDoc(doc(db, ATTENDANCE_COL, record.id), cleanDoc(record));
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsDeleteAttendance(recordId: string): Promise<void> {
  const path = `${ATTENDANCE_COL}/${recordId}`;
  try {
    await deleteDoc(doc(db, ATTENDANCE_COL, recordId));
  } catch (err) {
    throw logFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fsUpsertAnnouncement(ann: Announcement): Promise<void> {
  const path = `${ANNOUNCEMENTS_COL}/${ann.id}`;
  try {
    await setDoc(doc(db, ANNOUNCEMENTS_COL, ann.id), cleanDoc(ann));
  } catch (err) {
    throw logFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fsDeleteAnnouncement(annId: string): Promise<void> {
  const path = `${ANNOUNCEMENTS_COL}/${annId}`;
  try {
    await deleteDoc(doc(db, ANNOUNCEMENTS_COL, annId));
  } catch (err) {
    throw logFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Replaces remote Firestore collections with fresh seed data (only triggered by explicit reset confirm).
 */
export async function fsResetAllData(seedState: PlatformState): Promise<void> {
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
