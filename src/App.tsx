import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdminSubTab,
  Announcement,
  AnnouncementCategory,
  AttendanceRecord,
  AttendanceStatus,
  GradeRecord,
  HonorRollConfig,
  PlatformSettings,
  PlatformState,
  Role,
  TabKey,
  UserAccount,
} from './types';
import {
  computeStudentSummaries,
  generateId,
  getCurrentDateTimeLabel,
  getTodayDateString,
  getUniqueGroups,
  isOwnerAssistant,
  loadPlatformState,
  loadSessionUserId,
  resetPlatformState,
  savePlatformState,
  saveSessionUserId,
} from './utils/storage';
import { ASSISTANT_DEFAULT_PASSWORD } from './data/seedData';
import {
  ensureInitialSeed,
  ensureOwnerAssistantAccount,
  fetchAccountById,
  fsDeleteAccountAndRecords,
  fsDeleteMultipleAccountsAndRecords,
  fsDeleteAnnouncement,
  fsDeleteAttendance,
  fsDeleteGrade,
  fsDeleteGradesBatch,
  fsDeleteGroupBatch,
  fsRenameGroupBatch,
  fsResetAllData,
  fsSaveConfig,
  fsUnlockAllAccounts,
  fsUpdateAccountFields,
  fsUpsertAccount,
  fsUpsertAnnouncement,
  fsUpsertAttendance,
  fsUpsertGrade,
  fsUpsertGradesBatch,
  subscribeToPlatformData,
} from './services/firestoreSync';
import { LoginScreen } from './components/LoginScreen';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { GradesView } from './components/GradesView';
import { DailyGradeBatchItem, DailyGradesView } from './components/DailyGradesView';
import { AttendanceView } from './components/AttendanceView';
import { AnnouncementsView } from './components/AnnouncementsView';
import { AdminPanel } from './components/AdminPanel';
import { EditGradeModal } from './components/EditGradeModal';
import { EditAccountModal } from './components/EditAccountModal';
import { ConfirmModal } from './components/ConfirmModal';
import { Toast, ToastMessage, ToastTone } from './components/Toast';

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export default function App() {
  const [state, setState] = useState<PlatformState>(() => loadPlatformState());
  const [currentUserId, setCurrentUserId] = useState<string | null>(() =>
    loadSessionUserId()
  );
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>('students');
  const [editingGrade, setEditingGrade] = useState<GradeRecord | null>(null);
  const [editingAccount, setEditingAccount] = useState<UserAccount | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const permissionAlertedRef = useRef(false);
  const lastProtectionAlertRef = useRef(0);
  const initialSeedStateRef = useRef<PlatformState>(state);

  // Keep LocalStorage synced as an instant local cache
  useEffect(() => {
    savePlatformState(state);
  }, [state]);

  useEffect(() => {
    saveSessionUserId(currentUserId);
  }, [currentUserId]);

  const showToast = useCallback((text: string, tone: ToastTone = 'success') => {
    setToast({ id: generateId('toast'), text, tone });
  }, []);

  // Client-side content protection (context menu, copy/cut, drag, DevTools & save/view-source shortcuts)
  useEffect(() => {
    const notifyProtected = () => {
      const now = Date.now();
      if (now - lastProtectionAlertRef.current < 1600) return;
      lastProtectionAlertRef.current = now;
      showToast('المحتوى محمي لصالح منصة الأستاذ علاء طويرش', 'info');
    };

    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      notifyProtected();
    };

    const handleCopyOrCut = (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      notifyProtected();
    };

    const handleDragStart = (e: DragEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const code = e.code;
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      const shiftOrAlt = e.shiftKey || e.altKey;

      const isF12 = e.key === 'F12' || code === 'F12';
      const isInspect =
        ctrlOrMeta &&
        shiftOrAlt &&
        (key === 'i' || key === 'j' || key === 'c' || code === 'KeyI' || code === 'KeyJ' || code === 'KeyC');
      const isViewSource = ctrlOrMeta && (key === 'u' || code === 'KeyU');
      const isSavePage = ctrlOrMeta && (key === 's' || code === 'KeyS');
      const isCopyShortcut =
        ctrlOrMeta &&
        !e.shiftKey &&
        !e.altKey &&
        (key === 'c' || code === 'KeyC') &&
        !isEditableTarget(e.target);

      if (isF12 || isInspect || isViewSource || isSavePage || isCopyShortcut) {
        e.preventDefault();
        e.stopPropagation();
        notifyProtected();
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyOrCut);
    document.addEventListener('cut', handleCopyOrCut);
    document.addEventListener('dragstart', handleDragStart);
    window.addEventListener('keydown', handleKeyDown, { capture: true });

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyOrCut);
      document.removeEventListener('cut', handleCopyOrCut);
      document.removeEventListener('dragstart', handleDragStart);
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [showToast]);

  const reportSyncError = useCallback(
    (info: { code?: string; message?: string; error?: string }) => {
      if (info.code === 'permission-denied') {
        if (!permissionAlertedRef.current) {
          permissionAlertedRef.current = true;
          showToast(
            'تم الاتصال بـ Firebase لكن صلاحيات Firestore مغلقة حالياً. يرجى السماح بالقراءة والكتابة من قواعد Firestore في لوحة Firebase.',
            'error'
          );
        }
        return;
      }
      if (!permissionAlertedRef.current) {
        permissionAlertedRef.current = true;
        showToast(
          'تعذرت المزامنة مع السحابة مؤقتاً، سيتم العمل على النسخة المحفوظة محلياً.',
          'info'
        );
      }
    },
    [showToast]
  );

  // Real-time Firebase Firestore bootstrap + cross-device listeners
  useEffect(() => {
    let active = true;

    ensureInitialSeed(initialSeedStateRef.current)
      .then(() => ensureOwnerAssistantAccount())
      .catch((err) => {
        if (active) {
          reportSyncError(err as { code?: string; message?: string; error?: string });
        }
      });

    const unsubscribe = subscribeToPlatformData({
      onConfig: (groups, settings) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          groups,
          settings,
        }));
      },
      onAccounts: (accounts) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          accounts,
        }));
      },
      onGrades: (grades) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          grades,
        }));
      },
      onAttendance: (attendance) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          attendance,
        }));
      },
      onAnnouncements: (announcements) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          announcements,
        }));
      },
      onError: (err) => {
        if (active) reportSyncError(err);
      },
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [reportSyncError]);

  const currentUser = useMemo(() => {
    if (!currentUserId) return null;
    return state.accounts.find((acc) => acc.id === currentUserId) || null;
  }, [state.accounts, currentUserId]);

  const isAssistant = currentUser?.role === 'assistant';
  const isOwner = isOwnerAssistant(currentUser);

  // Ensure ONLY assistants can open the admin panel or daily exams tab
  useEffect(() => {
    if (
      currentUser &&
      !isAssistant &&
      (activeTab === 'admin' || activeTab === 'daily_grades')
    ) {
      setActiveTab('home');
    }
  }, [currentUser, isAssistant, activeTab]);

  const summaries = useMemo(() => computeStudentSummaries(state), [state]);
  const allGroups = useMemo(
    () => getUniqueGroups(state.accounts, state.groups),
    [state.accounts, state.groups]
  );

  const handleLoginSuccess = async (account: UserAccount) => {
    // Double-check Firestore directly so cross-device One-Time Login lock is enforced instantly
    if (account.role === 'student') {
      const fresh = await fetchAccountById(account.id);
      if (fresh && fresh.isLocked) {
        setState((prev) => ({
          ...prev,
          accounts: prev.accounts.map((a) => (a.id === fresh.id ? fresh : a)),
        }));
        showToast(
          'هذا الحساب مقفل حالياً لاستخدامه مسبقاً على جهاز آخر. يرجى مراجعة المساعد لفك القفل.',
          'error'
        );
        return;
      }
    }

    const loginTimestamp = getCurrentDateTimeLabel();

    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((acc) => {
        if (acc.id !== account.id) return acc;
        if (acc.role === 'student') {
          return { ...acc, isLocked: true, lastLoginAt: loginTimestamp };
        }
        return { ...acc, lastLoginAt: loginTimestamp };
      }),
    }));

    setCurrentUserId(account.id);
    setActiveTab('home');

    // Sync lock / lastLoginAt immediately to Firestore across all devices
    fsUpdateAccountFields(
      account.id,
      account.role === 'student'
        ? { isLocked: true, lastLoginAt: loginTimestamp }
        : { lastLoginAt: loginTimestamp }
    ).catch((err) => reportSyncError(err));

    if (account.role === 'student') {
      showToast(
        'تم تسجيل الدخول وقفل حسابك تلقائياً لحمايته من المشاركة على جهاز آخر.',
        'info'
      );
    } else if (account.role === 'teacher') {
      showToast(`أهلاً بك، ${account.name} — وضع المتابعة وإرسال التبليغات.`, 'success');
    } else if (isOwnerAssistant(account)) {
      showToast(`أهلاً بك، ${account.name} — المساعد المالك بصلاحيات كاملة.`, 'success');
    } else {
      showToast(`أهلاً بك، ${account.name} — إدارة الدرجات والحضور ومتابعة الحسابات.`, 'success');
    }
  };

  const handleLogout = () => {
    setCurrentUserId(null);
    setActiveTab('home');
    showToast('تم تسجيل الخروج بنجاح.', 'info');
  };

  const handleOpenAdminSection = (subTab: AdminSubTab) => {
    if (!isAssistant) return;
    if (subTab === 'honor_roll' && !isOwner) return;
    setAdminSubTab(subTab);
    setActiveTab('admin');
  };

  // --- Accounts CRUD (Owner Assistant full control + real-time Firestore sync) ---
  const handleAddAccount = (payload: {
    name: string;
    code: string;
    password: string;
    role: Role;
    group?: string;
    parentPhone?: string;
  }): boolean => {
    if (!isOwner) {
      showToast('إضافة الحسابات صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return false;
    }
    const duplicate = state.accounts.some(
      (a) => a.code.toUpperCase() === payload.code.toUpperCase()
    );
    if (duplicate) return false;

    const newAcc: UserAccount = {
      id: generateId(payload.role === 'student' ? 'st' : 'acc'),
      code: payload.code.toUpperCase(),
      password:
        payload.role === 'assistant'
          ? ASSISTANT_DEFAULT_PASSWORD
          : payload.password,
      name: payload.name,
      role: payload.role,
      group: payload.role === 'student' ? payload.group : undefined,
      parentPhone: payload.role === 'student' ? payload.parentPhone : undefined,
      isLocked: false,
      createdAt: getTodayDateString(),
    };

    setState((prev) => ({
      ...prev,
      accounts: [...prev.accounts, newAcc],
    }));
    fsUpsertAccount(newAcc).catch((err) => reportSyncError(err));
    showToast(`تمت إضافة حساب (${payload.name}) ومزامنته على السحابة.`);
    return true;
  };

  const handleSaveEditedAccount = (updated: UserAccount) => {
    if (!isOwner) {
      showToast('تعديل بيانات الحسابات صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      setEditingAccount(null);
      return;
    }
    const targetIsOwner = isOwnerAssistant(updated);
    const normalized: UserAccount = targetIsOwner
      ? {
          ...updated,
          role: 'assistant',
          isOwner: true,
        }
      : updated.role === 'assistant'
      ? {
          ...updated,
          password: ASSISTANT_DEFAULT_PASSWORD,
        }
      : updated;
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a.id === normalized.id ? normalized : a)),
    }));
    setEditingAccount(null);
    fsUpsertAccount(normalized).catch((err) => reportSyncError(err));
    showToast(`تم تحديث بيانات حساب (${normalized.name}) بنجاح.`);
  };

  const handleToggleLock = (studentId: string, lock: boolean) => {
    const target = state.accounts.find((a) => a.id === studentId);
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === studentId ? { ...a, isLocked: lock } : a
      ),
    }));
    fsUpdateAccountFields(studentId, { isLocked: lock }).catch((err) =>
      reportSyncError(err)
    );
    if (target) {
      showToast(
        lock
          ? `تم قفل حساب (${target.name}) يدوياً.`
          : `تم فك قفل حساب (${target.name}) وأصبح متاحاً للدخول من أي جهاز.`
      );
    }
  };

  const handleUnlockAllLocked = () => {
    const lockedIds = state.accounts
      .filter((a) => a.role === 'student' && a.isLocked)
      .map((a) => a.id);
    if (lockedIds.length === 0) return;

    setPendingConfirm({
      title: 'فك قفل جميع الحسابات المقفلة',
      description: `هل تريد فك قفل (${lockedIds.length}) حساب طالب مقفل دفعة واحدة وإتاحتها للدخول من جديد على جميع الأجهزة؟`,
      confirmLabel: 'نعم، فك قفل الكل',
      onConfirm: () => {
        setState((prev) => ({
          ...prev,
          accounts: prev.accounts.map((a) =>
            a.role === 'student' && a.isLocked ? { ...a, isLocked: false } : a
          ),
        }));
        setPendingConfirm(null);
        fsUnlockAllAccounts(lockedIds).catch((err) => reportSyncError(err));
        showToast(`تم فك قفل (${lockedIds.length}) حساب ومزامنتها فوراً.`);
      },
    });
  };

  const handleCopyCredentials = async (account: UserAccount) => {
    const text = `بيانات الدخول - منصة الأستاذ علاء طويرش التعليمية\nالاسم: ${account.name}\nالكود التعريفي: ${account.code}\nكلمة المرور: ${account.password}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast(`تم نسخ بيانات دخول (${account.name}).`);
    } catch {
      showToast(`الكود: ${account.code} · كلمة المرور: ${account.password}`, 'info');
    }
  };

  const handleDeleteAccount = (account: UserAccount) => {
    if (!isOwner) {
      showToast('حذف الطلاب والمساعدين صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return;
    }
    if (account.id === currentUser?.id || isOwnerAssistant(account)) {
      showToast('لا يمكن حذف حساب المساعد المالك.', 'error');
      return;
    }
    const isStudent = account.role === 'student';
    setPendingConfirm({
      title: isStudent ? 'حذف حساب الطالب' : 'حذف الحساب المسجل',
      description: isStudent
        ? `هل أنت متأكد من حذف الطالب (${account.name})؟ سيتم أيضاً حذف جميع درجاته وسجل حضوره بشكل نهائي من جميع الأجهزة.`
        : `هل أنت متأكد من حذف الحساب (${account.name})؟`,
      confirmLabel: 'حذف نهائي',
      destructive: true,
      onConfirm: () => {
        const gradeIds = isStudent
          ? state.grades.filter((g) => g.studentId === account.id).map((g) => g.id)
          : [];
        const attendanceIds = isStudent
          ? state.attendance.filter((r) => r.studentId === account.id).map((r) => r.id)
          : [];

        setState((prev) => ({
          ...prev,
          accounts: prev.accounts.filter((a) => a.id !== account.id),
          grades: isStudent
            ? prev.grades.filter((g) => g.studentId !== account.id)
            : prev.grades,
          attendance: isStudent
            ? prev.attendance.filter((r) => r.studentId !== account.id)
            : prev.attendance,
        }));
        setPendingConfirm(null);
        fsDeleteAccountAndRecords(account.id, gradeIds, attendanceIds).catch((err) =>
          reportSyncError(err)
        );
        showToast(`تم حذف حساب (${account.name}).`, 'info');
      },
    });
  };

  const handleDeleteMultipleAccounts = (accountsToDelete: UserAccount[]) => {
    if (!isOwner) {
      showToast('حذف الحسابات المسجلة صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return;
    }
    const safeTargets = accountsToDelete.filter(
      (a) => a.id !== currentUser?.id && !isOwnerAssistant(a)
    );
    if (safeTargets.length === 0) return;

    const targetIds = safeTargets.map((a) => a.id);
    const targetIdSet = new Set(targetIds);
    const studentCount = safeTargets.filter((a) => a.role === 'student').length;

    setPendingConfirm({
      title: `حذف (${safeTargets.length}) حساب مسجل`,
      description:
        studentCount > 0
          ? `هل أنت متأكد من حذف (${safeTargets.length}) حساب؟ سيتم أيضاً حذف جميع درجات وسجلات حضور الطلاب المحذوفين نهائياً من جميع الأجهزة.`
          : `هل أنت متأكد من حذف (${safeTargets.length}) حساب مسجل بشكل نهائي من جميع الأجهزة؟`,
      confirmLabel: 'حذف الحسابات',
      destructive: true,
      onConfirm: () => {
        const gradeIds = state.grades
          .filter((g) => targetIdSet.has(g.studentId))
          .map((g) => g.id);
        const attendanceIds = state.attendance
          .filter((r) => targetIdSet.has(r.studentId))
          .map((r) => r.id);

        setState((prev) => ({
          ...prev,
          accounts: prev.accounts.filter((a) => !targetIdSet.has(a.id)),
          grades: prev.grades.filter((g) => !targetIdSet.has(g.studentId)),
          attendance: prev.attendance.filter((r) => !targetIdSet.has(r.studentId)),
        }));
        setPendingConfirm(null);
        fsDeleteMultipleAccountsAndRecords(targetIds, gradeIds, attendanceIds).catch(
          (err) => reportSyncError(err)
        );
        showToast(`تم حذف (${safeTargets.length}) حساب ومزامنتها فوراً.`, 'info');
      },
    });
  };

  const handleUpdateHonorRoll = (honorRoll: HonorRollConfig) => {
    if (!isOwner) {
      showToast('التحكم بلوحة الشرف صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return;
    }
    const nextSettings: PlatformSettings = {
      ...state.settings,
      honorRoll,
    };
    setState((prev) => ({
      ...prev,
      settings: nextSettings,
    }));
    fsSaveConfig(allGroups, nextSettings).catch((err) => reportSyncError(err));
    showToast('تم حفظ تحديثات لوحة الشرف ومزامنتها على جميع الأجهزة.');
  };

  // --- Groups CRUD (Owner Assistant full control + real-time Firestore sync) ---
  const handleAddGroup = (groupName: string): boolean => {
    if (!isOwner) {
      showToast('إضافة المجموعات صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return false;
    }
    const exists = allGroups.some(
      (g) => g.trim().toLowerCase() === groupName.trim().toLowerCase()
    );
    if (exists) return false;
    const nextGroups = [...allGroups, groupName.trim()];
    setState((prev) => ({
      ...prev,
      groups: nextGroups,
    }));
    fsSaveConfig(nextGroups, state.settings).catch((err) => reportSyncError(err));
    showToast(`تم إنشاء المجموعة (${groupName}) بنجاح.`);
    return true;
  };

  const handleRenameGroup = (oldName: string, newName: string): boolean => {
    if (!isOwner) {
      showToast('تعديل المجموعات صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return false;
    }
    const exists = allGroups.some(
      (g) =>
        g.trim().toLowerCase() === newName.trim().toLowerCase() &&
        g !== oldName
    );
    if (exists) return false;
    const cleanNew = newName.trim();
    const nextGroups = allGroups.map((g) => (g === oldName ? cleanNew : g));
    const studentIds = state.accounts
      .filter((a) => a.role === 'student' && a.group === oldName)
      .map((a) => a.id);
    const announcementIds = state.announcements
      .filter((ann) => ann.targetGroup === oldName)
      .map((ann) => ann.id);

    setState((prev) => ({
      ...prev,
      groups: nextGroups,
      accounts: prev.accounts.map((a) =>
        a.role === 'student' && a.group === oldName ? { ...a, group: cleanNew } : a
      ),
      announcements: prev.announcements.map((ann) =>
        ann.targetGroup === oldName ? { ...ann, targetGroup: cleanNew } : ann
      ),
    }));
    fsRenameGroupBatch(
      nextGroups,
      state.settings,
      cleanNew,
      studentIds,
      announcementIds
    ).catch((err) => reportSyncError(err));
    showToast(`تم تعديل اسم المجموعة إلى (${cleanNew}).`);
    return true;
  };

  const handleDeleteGroup = (groupName: string) => {
    if (!isOwner) {
      showToast('حذف المجموعات صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return;
    }
    const studentsInGroup = state.accounts.filter(
      (a) => a.role === 'student' && a.group === groupName
    );
    const remainingGroups = allGroups.filter((g) => g !== groupName);

    if (studentsInGroup.length > 0 && remainingGroups.length === 0) {
      showToast(
        'لا يمكن حذف آخر مجموعة وهي تحتوي على طلاب. أنشئ مجموعة أخرى أولاً.',
        'error'
      );
      return;
    }

    const fallbackGroup = remainingGroups[0];
    setPendingConfirm({
      title: 'حذف المجموعة',
      description:
        studentsInGroup.length > 0
          ? `تضم مجموعة (${groupName}) حالياً ${studentsInGroup.length} طلاب. عند الحذف سيتم نقلهم تلقائياً إلى مجموعة (${fallbackGroup}). هل ترغب بالمتابعة؟`
          : `هل أنت متأكد من حذف مجموعة (${groupName})؟`,
      confirmLabel: 'حذف المجموعة',
      destructive: true,
      onConfirm: () => {
        const studentIdsToMove = studentsInGroup.map((s) => s.id);
        setState((prev) => ({
          ...prev,
          groups: remainingGroups,
          accounts:
            studentsInGroup.length > 0
              ? prev.accounts.map((a) =>
                  a.role === 'student' && a.group === groupName
                    ? { ...a, group: fallbackGroup }
                    : a
                )
              : prev.accounts,
        }));
        setPendingConfirm(null);
        fsDeleteGroupBatch(
          remainingGroups,
          state.settings,
          studentIdsToMove,
          studentsInGroup.length > 0 ? fallbackGroup : undefined
        ).catch((err) => reportSyncError(err));
        showToast(`تم حذف مجموعة (${groupName}).`, 'info');
      },
    });
  };

  // --- Grades CRUD ---
  const handleAddGrade = (payload: {
    studentId: string;
    examName: string;
    score: number;
    maxScore: number;
    date: string;
    notes?: string;
  }) => {
    const newGrade: GradeRecord = {
      id: generateId('gr'),
      ...payload,
    };
    setState((prev) => ({
      ...prev,
      grades: [newGrade, ...prev.grades],
    }));
    fsUpsertGrade(newGrade).catch((err) => reportSyncError(err));
    showToast('تم حفظ الدرجة ومزامنتها فوراً مع جميع الأجهزة.');
  };

  const handleSaveEditedGrade = (updated: GradeRecord) => {
    setState((prev) => ({
      ...prev,
      grades: prev.grades.map((g) => (g.id === updated.id ? updated : g)),
    }));
    setEditingGrade(null);
    fsUpsertGrade(updated).catch((err) => reportSyncError(err));
    showToast('تم تحديث درجة الطالب بنجاح.');
  };

  const handleDeleteGrade = (grade: GradeRecord) => {
    const st = state.accounts.find((a) => a.id === grade.studentId);
    setPendingConfirm({
      title: 'حذف الدرجة',
      description: `هل تريد حذف درجة (${grade.examName}) للطالب (${st?.name || 'الطالب'})؟`,
      confirmLabel: 'حذف',
      destructive: true,
      onConfirm: () => {
        setState((prev) => ({
          ...prev,
          grades: prev.grades.filter((g) => g.id !== grade.id),
        }));
        setPendingConfirm(null);
        fsDeleteGrade(grade.id).catch((err) => reportSyncError(err));
        showToast('تم حذف الدرجة من السجل.', 'info');
      },
    });
  };

  // --- Attendance CRUD ---
  const handleRecordAttendance = (payload: {
    studentId: string;
    date: string;
    status: AttendanceStatus;
    notes?: string;
  }) => {
    const st = state.accounts.find((a) => a.id === payload.studentId);
    const existing = state.attendance.find(
      (r) => r.studentId === payload.studentId && r.date === payload.date
    );
    const recordToSave: AttendanceRecord = existing
      ? { ...existing, status: payload.status, notes: payload.notes }
      : { id: generateId('att'), ...payload };

    setState((prev) => {
      const idx = prev.attendance.findIndex((r) => r.id === recordToSave.id);
      if (idx >= 0) {
        const next = [...prev.attendance];
        next[idx] = recordToSave;
        return { ...prev, attendance: next };
      }
      return { ...prev, attendance: [recordToSave, ...prev.attendance] };
    });

    fsUpsertAttendance(recordToSave).catch((err) => reportSyncError(err));

    const label =
      payload.status === 'present'
        ? 'حاضر'
        : payload.status === 'absent'
        ? 'غائب'
        : 'مجاز';
    showToast(
      `تم تسجيل (${st?.name || 'الطالب'}) كـ "${label}" بتاريخ ${payload.date}.`,
      payload.status === 'absent' ? 'info' : 'success'
    );
  };

  const handleDeleteAttendance = (record: AttendanceRecord) => {
    setPendingConfirm({
      title: 'حذف سجل الحضور',
      description: `هل تريد حذف سجل الحضور بتاريخ ${record.date}؟`,
      confirmLabel: 'حذف',
      destructive: true,
      onConfirm: () => {
        setState((prev) => ({
          ...prev,
          attendance: prev.attendance.filter((r) => r.id !== record.id),
        }));
        setPendingConfirm(null);
        fsDeleteAttendance(record.id).catch((err) => reportSyncError(err));
        showToast('تم حذف السجل بنجاح.', 'info');
      },
    });
  };

  // --- Settings & Announcements ---
  const handleUpdateSettings = (settings: PlatformSettings) => {
    setState((prev) => ({
      ...prev,
      settings,
    }));
    fsSaveConfig(allGroups, settings).catch((err) => reportSyncError(err));
    showToast('تم تحديث شريط التنبيهات وموعد الامتحان الوزاري على جميع الأجهزة.');
  };

  const handleAddAnnouncement = (payload: {
    title: string;
    body: string;
    category: AnnouncementCategory;
    targetGroup: string;
  }) => {
    if (!currentUser) return;
    const newAnn: Announcement = {
      id: generateId('ann'),
      title: payload.title,
      body: payload.body,
      category: payload.category,
      targetGroup: payload.targetGroup,
      authorName: currentUser.name,
      authorRole: currentUser.role,
      createdAt: getTodayDateString(),
    };
    setState((prev) => ({
      ...prev,
      announcements: [newAnn, ...prev.announcements],
    }));
    fsUpsertAnnouncement(newAnn).catch((err) => reportSyncError(err));
    showToast(
      payload.category === 'urgent'
        ? 'تم نشر التبليغ المهم وسيظهر فوراً في شريط الصفحة الرئيسية.'
        : payload.targetGroup === 'الكل'
        ? 'تم إرسال الإشعار لجميع الطلبة بنجاح.'
        : `تم إرسال الإشعار إلى مجموعة (${payload.targetGroup}).`
    );
  };

  const handleDeleteAnnouncement = (ann: Announcement) => {
    setPendingConfirm({
      title: 'حذف التبليغ',
      description: `هل أنت متأكد من حذف التبليغ "${ann.title}"؟`,
      confirmLabel: 'حذف',
      destructive: true,
      onConfirm: () => {
        setState((prev) => ({
          ...prev,
          announcements: prev.announcements.filter((a) => a.id !== ann.id),
        }));
        setPendingConfirm(null);
        fsDeleteAnnouncement(ann.id).catch((err) => reportSyncError(err));
        showToast('تم حذف التبليغ.', 'info');
      },
    });
  };

  // --- Daily Exams Batch Publish ---
  const handlePublishDailyBatch = (payload: {
    examName: string;
    maxScore: number;
    date: string;
    group: string;
    entries: DailyGradeBatchItem[];
    notifyStudents: boolean;
  }) => {
    if (!currentUser) return;

    const upsertedGrades: GradeRecord[] = [];
    const nextGrades = [...state.grades];

    payload.entries.forEach((entry) => {
      const existingIdx = nextGrades.findIndex(
        (g) =>
          g.studentId === entry.studentId &&
          g.examName === payload.examName &&
          g.date === payload.date
      );
      if (existingIdx >= 0) {
        const updated: GradeRecord = {
          ...nextGrades[existingIdx],
          score: entry.score,
          maxScore: payload.maxScore,
          notes: entry.notes,
        };
        nextGrades[existingIdx] = updated;
        upsertedGrades.push(updated);
      } else {
        const created: GradeRecord = {
          id: generateId('gr'),
          studentId: entry.studentId,
          examName: payload.examName,
          score: entry.score,
          maxScore: payload.maxScore,
          date: payload.date,
          notes: entry.notes,
        };
        nextGrades.unshift(created);
        upsertedGrades.push(created);
      }
    });

    const newAnnouncement: Announcement | undefined = payload.notifyStudents
      ? {
          id: generateId('ann'),
          title: `نشر نتائج: ${payload.examName}`,
          body: `تم نشر درجات (${payload.examName}) بتاريخ ${payload.date} لـ ${
            payload.group === 'الكل' ? 'جميع الطلبة' : payload.group
          } (الدرجة العظمى: ${payload.maxScore}). يرجى الدخول إلى تبويب «الدرجات» للاطلاع على نتيجتك.`,
          category: 'exam',
          targetGroup: payload.group,
          authorName: currentUser.name,
          authorRole: currentUser.role,
          createdAt: getTodayDateString(),
        }
      : undefined;

    setState((prev) => ({
      ...prev,
      grades: nextGrades,
      announcements: newAnnouncement
        ? [newAnnouncement, ...prev.announcements]
        : prev.announcements,
    }));

    fsUpsertGradesBatch(upsertedGrades, newAnnouncement).catch((err) =>
      reportSyncError(err)
    );

    showToast(
      payload.notifyStudents
        ? `تم نشر (${payload.entries.length}) درجة ومزامنتها مع إرسال تبليغ للطلبة.`
        : `تم نشر (${payload.entries.length}) درجة ومزامنتها فوراً مع جميع الأجهزة.`
    );
  };

  const handleDeleteDailyBatch = (examName: string, date: string) => {
    const idsToDelete = state.grades
      .filter((g) => g.examName === examName && g.date === date)
      .map((g) => g.id);

    setPendingConfirm({
      title: 'حذف دفعة الامتحان',
      description: `هل أنت متأكد من حذف جميع درجات امتحان (${examName}) بتاريخ ${date} وعددها (${idsToDelete.length}) سجل؟`,
      confirmLabel: 'حذف الكل',
      destructive: true,
      onConfirm: () => {
        setState((prev) => ({
          ...prev,
          grades: prev.grades.filter(
            (g) => !(g.examName === examName && g.date === date)
          ),
        }));
        setPendingConfirm(null);
        fsDeleteGradesBatch(idsToDelete).catch((err) => reportSyncError(err));
        showToast(`تم حذف دفعة امتحان (${examName}).`, 'info');
      },
    });
  };

  const handleRequestResetData = () => {
    if (!isOwner) {
      showToast('استعادة البيانات صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return;
    }
    setPendingConfirm({
      title: 'استعادة البيانات التجريبية',
      description:
        'سيؤدي هذا الإجراء إلى مسح التعديلات الحالية في قاعدة البيانات السحابية والمحلية وإعادة تحميل الأسماء والمجموعات والدرجات والتبليغات الافتراضية. هل ترغب بالمتابعة؟',
      confirmLabel: 'نعم، استعادة الافتراضي',
      destructive: true,
      onConfirm: () => {
        const fresh = resetPlatformState();
        setState(fresh);
        setPendingConfirm(null);
        fsResetAllData(fresh).catch((err) => reportSyncError(err));
        showToast('تمت استعادة البيانات التجريبية الافتراضية ومزامنتها.');
      },
    });
  };

  if (!currentUser) {
    return (
      <>
        <LoginScreen
          accounts={state.accounts}
          academicYear={state.settings.academicYear}
          onLoginSuccess={handleLoginSuccess}
        />
        <Toast toast={toast} onClose={() => setToast(null)} />
      </>
    );
  }

  const editingStudentName = editingGrade
    ? state.accounts.find((a) => a.id === editingGrade.studentId)?.name || ''
    : '';

  return (
    <div className="min-h-screen flex flex-col bg-[#090D14] text-[#F1F5F9]">
      <Header
        currentUser={currentUser}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLogout={handleLogout}
      />

      <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-7 py-5 sm:py-6">
        {activeTab === 'home' && (
          <HomeView
            currentUser={currentUser}
            state={state}
            summaries={summaries}
            onNavigateTab={setActiveTab}
            onOpenAdminSection={handleOpenAdminSection}
          />
        )}

        {activeTab === 'grades' && (
          <GradesView
            currentUser={currentUser}
            state={state}
            summaries={summaries}
            onOpenAdminSection={handleOpenAdminSection}
            onEditGrade={setEditingGrade}
            onDeleteGrade={handleDeleteGrade}
          />
        )}

        {activeTab === 'daily_grades' && isAssistant && (
          <DailyGradesView
            state={state}
            onPublishBatch={handlePublishDailyBatch}
            onNavigateTab={setActiveTab}
            onDeleteBatch={handleDeleteDailyBatch}
          />
        )}

        {activeTab === 'attendance' && (
          <AttendanceView
            currentUser={currentUser}
            state={state}
            onOpenAdminSection={handleOpenAdminSection}
            onDeleteAttendance={handleDeleteAttendance}
          />
        )}

        {activeTab === 'announcements' && (
          <AnnouncementsView
            currentUser={currentUser}
            state={state}
            onAddAnnouncement={handleAddAnnouncement}
            onDeleteAnnouncement={handleDeleteAnnouncement}
          />
        )}

        {activeTab === 'admin' && isAssistant && (
          <AdminPanel
            currentUser={currentUser}
            state={state}
            summaries={summaries}
            initialSubTab={adminSubTab}
            onSubTabChange={setAdminSubTab}
            onAddAccount={handleAddAccount}
            onEditAccount={setEditingAccount}
            onToggleLock={handleToggleLock}
            onUnlockAllLocked={handleUnlockAllLocked}
            onCopyCredentials={handleCopyCredentials}
            onDeleteAccount={handleDeleteAccount}
            onDeleteMultipleAccounts={handleDeleteMultipleAccounts}
            onUpdateHonorRoll={handleUpdateHonorRoll}
            onAddGroup={handleAddGroup}
            onRenameGroup={handleRenameGroup}
            onDeleteGroup={handleDeleteGroup}
            onAddGrade={handleAddGrade}
            onEditGrade={setEditingGrade}
            onDeleteGrade={handleDeleteGrade}
            onRecordAttendance={handleRecordAttendance}
            onUpdateSettings={handleUpdateSettings}
            onAddAnnouncement={handleAddAnnouncement}
            onDeleteAnnouncement={handleDeleteAnnouncement}
            onRequestResetData={handleRequestResetData}
          />
        )}
      </main>

      <footer className="px-4 sm:px-6 lg:px-7 pb-4 pt-2">
        <div className="max-w-[1600px] mx-auto px-4 py-2.5 bg-[#111726] border border-white/[0.08] rounded-lg flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#8E9BB0]">
          <p>
            <strong className="text-white font-bold">
              منصة الأستاذ علاء طويرش التعليمية
            </strong>{' '}
            — لوحة التحكم الإدارية والتشغيلية الموحدة
          </p>
          <p className="font-mono-num">
            {state.settings.academicYear} · جميع الحقوق محفوظة
          </p>
        </div>
      </footer>

      <EditGradeModal
        grade={editingGrade}
        studentName={editingStudentName}
        onSave={handleSaveEditedGrade}
        onCancel={() => setEditingGrade(null)}
      />

      <EditAccountModal
        account={editingAccount}
        groups={allGroups}
        existingCodes={state.accounts.map((a) => a.code)}
        onSave={handleSaveEditedAccount}
        onCancel={() => setEditingAccount(null)}
      />

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        confirmLabel={pendingConfirm?.confirmLabel}
        destructive={pendingConfirm?.destructive}
        onConfirm={() => pendingConfirm?.onConfirm()}
        onCancel={() => setPendingConfirm(null)}
      />

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
