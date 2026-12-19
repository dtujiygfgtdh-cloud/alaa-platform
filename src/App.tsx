import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdminSubTab,
  Announcement,
  AnnouncementCategory,
  AttendanceRecord,
  AttendanceStatus,
  ChatMessage,
  ChatMessageType,
  GradeRecord,
  HonorRollConfig,
  PlatformSettings,
  PlatformState,
  Role,
  StudySummary,
  SummaryImage,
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
  fsDeleteChatMessage,
  fsDeleteGrade,
  fsDeleteGradesBatch,
  fsDeleteGroupBatch,
  fsDeleteSummaryWithImages,
  fsLockStudentSelfOnLogin,
  fsRecordStaffLogin,
  fsRenameGroupBatch,
  fsResetAllData,
  fsSaveConfig,
  fsSaveSummaryWithImages,
  fsSendChatMessage,
  fsUnlockAllAccounts,
  fsUpdateAccountLock,
  fsUpsertAccount,
  fsUpsertAnnouncement,
  fsUpsertAttendance,
  fsUpsertGrade,
  fsUpsertGradesBatch,
  subscribeToChatMessages,
  subscribeToPlatformData,
  subscribeToSummaries,
  subscribeToSummaryImages,
} from './services/firestoreSync';
import {
  ASSISTANTS_GROUP_ROOM_ID,
  buildChatRoomsForUser,
  countUnreadForRoom,
  getAccessibleRoomIds,
  loadChatMuted,
  loadChatReadMap,
  playNotificationChime,
  saveChatMuted,
  saveChatReadMap,
} from './utils/chatHelpers';
import { LoginScreen } from './components/LoginScreen';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { GradesView } from './components/GradesView';
import { DailyGradeBatchItem, DailyGradesView } from './components/DailyGradesView';
import { AttendanceView } from './components/AttendanceView';
import { AnnouncementsView } from './components/AnnouncementsView';
import { SummariesView } from './components/SummariesView';
import { SummaryFormDraftImage } from './components/SummaryFormModal';
import { ChatView } from './components/ChatView';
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

  // Staff internal chat state (teacher & assistants only)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [activeChatRoomId, setActiveChatRoomId] = useState<string>(
    ASSISTANTS_GROUP_ROOM_ID
  );
  const [chatReadMap, setChatReadMap] = useState<Record<string, string>>({});
  const [chatMuted, setChatMuted] = useState<boolean>(() => loadChatMuted());

  // Study summaries state (all logged-in users view; teacher & assistants manage)
  const [studySummaries, setStudySummaries] = useState<StudySummary[]>([]);
  const [summaryImages, setSummaryImages] = useState<SummaryImage[]>([]);
  const chatMutedRef = useRef(chatMuted);
  const activeTabRef = useRef(activeTab);
  const activeChatRoomIdRef = useRef(activeChatRoomId);
  const chatInitialLoadedRef = useRef(false);
  const seenChatIdsRef = useRef<Set<string>>(new Set());
  const accountsRef = useRef(state.accounts);

  useEffect(() => {
    chatMutedRef.current = chatMuted;
  }, [chatMuted]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    activeChatRoomIdRef.current = activeChatRoomId;
  }, [activeChatRoomId]);

  useEffect(() => {
    accountsRef.current = state.accounts;
  }, [state.accounts]);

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
      if (info.code === 'auth-denied') {
        showToast(
          info.message || info.error || 'غير مصرح لك بتنفيذ هذه العملية.',
          'error'
        );
        return;
      }
      if (info.code === 'invalid-input') {
        showToast(
          info.message || info.error || 'البيانات المدخلة غير صالحة.',
          'error'
        );
        return;
      }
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
  const canUseChat = isAssistant || currentUser?.role === 'teacher';

  // Live Firestore subscription for study summaries & their images (all authenticated roles)
  useEffect(() => {
    if (!currentUser) {
      setStudySummaries([]);
      setSummaryImages([]);
      return;
    }

    const unsubSummaries = subscribeToSummaries(
      (list) => setStudySummaries(list),
      (err) => reportSyncError(err)
    );
    const unsubSummaryImages = subscribeToSummaryImages(
      (list) => setSummaryImages(list),
      (err) => reportSyncError(err)
    );

    return () => {
      unsubSummaries();
      unsubSummaryImages();
    };
  }, [currentUser, reportSyncError]);

  const handleSaveSummary = async (payload: {
    summaryId?: string;
    title: string;
    chapter: string;
    description?: string;
    images: SummaryFormDraftImage[];
  }): Promise<boolean> => {
    if (!currentUser || !canUseChat) {
      showToast('إضافة أو تعديل الملخصات صلاحية خاصة بالأستاذ والمساعدين.', 'error');
      return false;
    }

    const isEditing = Boolean(payload.summaryId);
    const existing = isEditing
      ? studySummaries.find((s) => s.id === payload.summaryId)
      : undefined;
    const summaryId = existing ? existing.id : generateId('sum');
    const nowIso = new Date().toISOString();

    const imagesToUpsert: SummaryImage[] = payload.images.map((img, idx) => ({
      id: img.id,
      summaryId,
      order: idx,
      dataUrl: img.dataUrl,
      fileName: img.fileName,
    }));

    const keptIds = new Set(imagesToUpsert.map((img) => img.id));
    const imageIdsToDelete = existing
      ? existing.imageIds.filter((id) => !keptIds.has(id))
      : [];

    const summaryDoc: StudySummary = {
      id: summaryId,
      title: payload.title,
      chapter: payload.chapter,
      description: payload.description,
      imageIds: imagesToUpsert.map((img) => img.id),
      authorId: existing ? existing.authorId : currentUser.id,
      authorName: existing ? existing.authorName : currentUser.name,
      authorRole: existing ? existing.authorRole : currentUser.role,
      createdAt: existing ? existing.createdAt : nowIso,
      updatedAt: isEditing ? nowIso : undefined,
    };

    try {
      await fsSaveSummaryWithImages(
        currentUser.id,
        summaryDoc,
        imagesToUpsert,
        imageIdsToDelete
      );
      showToast(
        isEditing
          ? 'تم حفظ تعديلات الملخص بنجاح ومزامنتها مع الطلبة.'
          : 'تم نشر الملخص الجديد بنجاح وإتاحته لجميع الطلبة.'
      );
      return true;
    } catch (err) {
      reportSyncError(err as { code?: string; message?: string; error?: string });
      return false;
    }
  };

  const handleDeleteSummary = (summary: StudySummary) => {
    if (!currentUser || !canUseChat) {
      showToast('حذف الملخصات صلاحية خاصة بالأستاذ والمساعدين.', 'error');
      return;
    }
    const actorId = currentUser.id;
    setPendingConfirm({
      title: 'حذف الملخص الدراسي',
      description: `هل أنت متأكد من حذف ملخص (${summary.title}) وجميع صوره نهائياً من المنصة؟`,
      confirmLabel: 'حذف نهائي',
      destructive: true,
      onConfirm: () => {
        setPendingConfirm(null);
        fsDeleteSummaryWithImages(actorId, summary.id, summary.imageIds)
          .then(() => showToast('تم حذف الملخص بنجاح.', 'info'))
          .catch((err) => reportSyncError(err));
      },
    });
  };

  // Ensure role-restricted tabs remain protected
  useEffect(() => {
    if (!currentUser) return;
    if (!isAssistant && (activeTab === 'admin' || activeTab === 'daily_grades')) {
      setActiveTab('home');
    }
    if (!canUseChat && activeTab === 'chat') {
      setActiveTab('home');
    }
  }, [currentUser, isAssistant, canUseChat, activeTab]);

  // Load read timestamps & subscribe to live Firestore chat ONLY for teacher & assistants
  useEffect(() => {
    if (!currentUser || !canUseChat) {
      setChatMessages([]);
      setChatReadMap({});
      chatInitialLoadedRef.current = false;
      seenChatIdsRef.current = new Set();
      return;
    }

    setChatReadMap(loadChatReadMap(currentUser.id));
    chatInitialLoadedRef.current = false;
    seenChatIdsRef.current = new Set();

    const unsubChat = subscribeToChatMessages(
      (incoming) => {
        const accessible = getAccessibleRoomIds(currentUser, accountsRef.current);

        // On first snapshot, seed seen IDs so old messages don't chime
        if (!chatInitialLoadedRef.current) {
          chatInitialLoadedRef.current = true;
          incoming.forEach((m) => seenChatIdsRef.current.add(m.id));
          setChatMessages(incoming);
          return;
        }

        // Detect brand-new incoming messages from other staff members
        const newlyArrived = incoming.filter(
          (m) =>
            !seenChatIdsRef.current.has(m.id) &&
            m.senderId !== currentUser.id &&
            accessible.has(m.roomId)
        );
        incoming.forEach((m) => seenChatIdsRef.current.add(m.id));

        if (newlyArrived.length > 0) {
          if (!chatMutedRef.current) {
            playNotificationChime();
          }
          const latest = newlyArrived[newlyArrived.length - 1];
          const viewingThisRoom =
            activeTabRef.current === 'chat' &&
            activeChatRoomIdRef.current === latest.roomId;
          if (!viewingThisRoom) {
            const snippet =
              latest.type === 'image'
                ? 'أرسل صورة'
                : latest.type === 'audio'
                ? 'أرسل تسجيلاً صوتياً'
                : latest.text || '';
            showToast(
              `رسالة جديدة من ${latest.senderName}: ${snippet.slice(0, 48)}`,
              'info'
            );
          }
        }

        setChatMessages(incoming);
      },
      (err) => reportSyncError(err)
    );

    return () => {
      unsubChat();
    };
  }, [currentUser, canUseChat, reportSyncError, showToast]);

  // Mark active room as read automatically while user is inside Chat tab
  useEffect(() => {
    if (!currentUser || !canUseChat || activeTab !== 'chat') return;
    const roomMsgs = chatMessages.filter((m) => m.roomId === activeChatRoomId);
    const latestTs =
      roomMsgs.length > 0
        ? roomMsgs[roomMsgs.length - 1].createdAt
        : new Date().toISOString();

    setChatReadMap((prev) => {
      if (prev[activeChatRoomId] && prev[activeChatRoomId] >= latestTs) {
        return prev;
      }
      const next = { ...prev, [activeChatRoomId]: latestTs };
      saveChatReadMap(currentUser.id, next);
      return next;
    });
  }, [currentUser, canUseChat, activeTab, activeChatRoomId, chatMessages]);

  const unreadChatCount = useMemo(() => {
    if (!currentUser || !canUseChat) return 0;
    const rooms = buildChatRoomsForUser(currentUser, state.accounts);
    return rooms.reduce(
      (sum, room) =>
        sum +
        countUnreadForRoom(
          chatMessages,
          room.id,
          currentUser.id,
          chatReadMap[room.id]
        ),
      0
    );
  }, [currentUser, canUseChat, state.accounts, chatMessages, chatReadMap]);

  const handleToggleChatMute = () => {
    setChatMuted((prev) => {
      const next = !prev;
      saveChatMuted(next);
      showToast(
        next ? 'تم كتم صوت إشعارات المراسلة.' : 'تم تفعيل صوت إشعارات المراسلة.',
        'info'
      );
      return next;
    });
  };

  const handleSendChatMessage = async (payload: {
    roomId: string;
    type: ChatMessageType;
    text?: string;
    imageData?: string;
    audioData?: string;
    audioDuration?: number;
  }): Promise<boolean> => {
    if (!currentUser || !canUseChat) return false;
    const newMsg: ChatMessage = {
      id: generateId('msg'),
      roomId: payload.roomId,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderRole: currentUser.role,
      senderIsOwner: isOwner ? true : undefined,
      type: payload.type,
      text: payload.text,
      imageData: payload.imageData,
      audioData: payload.audioData,
      audioDuration: payload.audioDuration,
      createdAt: new Date().toISOString(),
    };

    // Optimistic idempotent update
    seenChatIdsRef.current.add(newMsg.id);
    setChatMessages((prev) =>
      prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]
    );

    try {
      await fsSendChatMessage(currentUser.id, newMsg);
      return true;
    } catch (err) {
      setChatMessages((prev) => prev.filter((m) => m.id !== newMsg.id));
      reportSyncError(err as { code?: string; message?: string; error?: string });
      return false;
    }
  };

  const handleDeleteChatMessage = (msg: ChatMessage) => {
    if (!currentUser || !canUseChat || (msg.senderId !== currentUser.id && !isOwner)) {
      showToast('غير مصرح لك بحذف هذه الرسالة.', 'error');
      return;
    }
    const actorId = currentUser.id;
    const prevSnapshot = msg;
    setPendingConfirm({
      title: 'حذف الرسالة',
      description: 'هل تريد حذف هذه الرسالة من المحادثة لدى الجميع؟',
      confirmLabel: 'حذف',
      destructive: true,
      onConfirm: () => {
        setChatMessages((prev) => prev.filter((m) => m.id !== msg.id));
        setPendingConfirm(null);
        fsDeleteChatMessage(actorId, msg.id)
          .then(() => showToast('تم حذف الرسالة.', 'info'))
          .catch((err) => {
            setChatMessages((prev) =>
              prev.some((m) => m.id === prevSnapshot.id)
                ? prev
                : [...prev, prevSnapshot].sort((a, b) =>
                    a.createdAt.localeCompare(b.createdAt)
                  )
            );
            reportSyncError(err);
          });
      },
    });
  };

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
    if (account.role === 'student') {
      fsLockStudentSelfOnLogin(account.id, loginTimestamp).catch((err) =>
        reportSyncError(err)
      );
    } else {
      fsRecordStaffLogin(account.id, loginTimestamp).catch((err) =>
        reportSyncError(err)
      );
    }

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
    if (!currentUser || !isOwner) {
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

    const actorId = currentUser.id;
    setState((prev) => ({
      ...prev,
      accounts: [...prev.accounts, newAcc],
    }));
    fsUpsertAccount(actorId, newAcc)
      .then(() => showToast(`تمت إضافة حساب (${payload.name}) ومزامنته على السحابة.`))
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          accounts: prev.accounts.filter((a) => a.id !== newAcc.id),
        }));
        reportSyncError(err);
      });
    return true;
  };

  const handleSaveEditedAccount = (updated: UserAccount) => {
    if (!currentUser || !isOwner) {
      showToast('تعديل بيانات الحسابات صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      setEditingAccount(null);
      return;
    }
    const prevAccount = state.accounts.find((a) => a.id === updated.id);
    const targetIsOwner = isOwnerAssistant(prevAccount || updated);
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
          isOwner: false,
        }
      : {
          ...updated,
          isOwner: false,
        };
    const actorId = currentUser.id;
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a.id === normalized.id ? normalized : a)),
    }));
    setEditingAccount(null);
    fsUpsertAccount(actorId, normalized)
      .then(() => showToast(`تم تحديث بيانات حساب (${normalized.name}) بنجاح.`))
      .catch((err) => {
        if (prevAccount) {
          setState((prev) => ({
            ...prev,
            accounts: prev.accounts.map((a) => (a.id === prevAccount.id ? prevAccount : a)),
          }));
        }
        reportSyncError(err);
      });
  };

  const handleToggleLock = (studentId: string, lock: boolean) => {
    if (!currentUser || !isAssistant) {
      showToast('قفل أو فك قفل الحسابات صلاحية خاصة بالمساعدين فقط.', 'error');
      return;
    }
    const target = state.accounts.find((a) => a.id === studentId);
    if (!target || target.role !== 'student') {
      showToast('لا يمكن قفل أو فك قفل هذا الحساب.', 'error');
      return;
    }
    const prevLock = target.isLocked;
    const actorId = currentUser.id;
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === studentId ? { ...a, isLocked: lock } : a
      ),
    }));
    fsUpdateAccountLock(actorId, studentId, lock)
      .then(() =>
        showToast(
          lock
            ? `تم قفل حساب (${target.name}) يدوياً.`
            : `تم فك قفل حساب (${target.name}) وأصبح متاحاً للدخول من أي جهاز.`
        )
      )
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          accounts: prev.accounts.map((a) =>
            a.id === studentId ? { ...a, isLocked: prevLock } : a
          ),
        }));
        reportSyncError(err);
      });
  };

  const handleUnlockAllLocked = () => {
    if (!currentUser || !isAssistant) {
      showToast('فك قفل الحسابات صلاحية خاصة بالمساعدين فقط.', 'error');
      return;
    }
    const lockedIds = state.accounts
      .filter((a) => a.role === 'student' && a.isLocked)
      .map((a) => a.id);
    if (lockedIds.length === 0) return;

    const actorId = currentUser.id;
    const lockedIdSet = new Set(lockedIds);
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
        fsUnlockAllAccounts(actorId, lockedIds)
          .then(() => showToast(`تم فك قفل (${lockedIds.length}) حساب ومزامنتها فوراً.`))
          .catch((err) => {
            setState((prev) => ({
              ...prev,
              accounts: prev.accounts.map((a) =>
                lockedIdSet.has(a.id) ? { ...a, isLocked: true } : a
              ),
            }));
            reportSyncError(err);
          });
      },
    });
  };

  const handleCopyCredentials = async (account: UserAccount) => {
    if (!isAssistant) {
      showToast('نسخ بيانات الدخول صلاحية خاصة بالمساعدين فقط.', 'error');
      return;
    }
    const text = `بيانات الدخول - منصة الأستاذ علاء طويرش التعليمية\nالاسم: ${account.name}\nالكود التعريفي: ${account.code}\nكلمة المرور: ${account.password}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast(`تم نسخ بيانات دخول (${account.name}).`);
    } catch {
      showToast(`الكود: ${account.code} · كلمة المرور: ${account.password}`, 'info');
    }
  };

  const handleDeleteAccount = (account: UserAccount) => {
    if (!currentUser || !isOwner) {
      showToast('حذف الطلاب والمساعدين صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return;
    }
    if (account.id === currentUser.id || isOwnerAssistant(account)) {
      showToast('لا يمكن حذف حساب المساعد المالك.', 'error');
      return;
    }
    const isStudent = account.role === 'student';
    const actorId = currentUser.id;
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
        const prevSnapshot = state;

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
        fsDeleteAccountAndRecords(actorId, account.id, gradeIds, attendanceIds)
          .then(() => showToast(`تم حذف حساب (${account.name}).`, 'info'))
          .catch((err) => {
            setState(prevSnapshot);
            reportSyncError(err);
          });
      },
    });
  };

  const handleDeleteMultipleAccounts = (accountsToDelete: UserAccount[]) => {
    if (!currentUser || !isOwner) {
      showToast('حذف الحسابات المسجلة صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return;
    }
    const safeTargets = accountsToDelete.filter(
      (a) => a.id !== currentUser.id && !isOwnerAssistant(a)
    );
    if (safeTargets.length === 0) return;

    const targetIds = safeTargets.map((a) => a.id);
    const targetIdSet = new Set(targetIds);
    const studentCount = safeTargets.filter((a) => a.role === 'student').length;
    const actorId = currentUser.id;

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
        const prevSnapshot = state;

        setState((prev) => ({
          ...prev,
          accounts: prev.accounts.filter((a) => !targetIdSet.has(a.id)),
          grades: prev.grades.filter((g) => !targetIdSet.has(g.studentId)),
          attendance: prev.attendance.filter((r) => !targetIdSet.has(r.studentId)),
        }));
        setPendingConfirm(null);
        fsDeleteMultipleAccountsAndRecords(actorId, targetIds, gradeIds, attendanceIds)
          .then(() => showToast(`تم حذف (${safeTargets.length}) حساب ومزامنتها فوراً.`, 'info'))
          .catch((err) => {
            setState(prevSnapshot);
            reportSyncError(err);
          });
      },
    });
  };

  const handleUpdateHonorRoll = (honorRoll: HonorRollConfig) => {
    if (!currentUser || !isOwner) {
      showToast('التحكم بلوحة الشرف صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return;
    }
    const prevSettings = state.settings;
    const nextSettings: PlatformSettings = {
      ...state.settings,
      honorRoll,
    };
    const actorId = currentUser.id;
    setState((prev) => ({
      ...prev,
      settings: nextSettings,
    }));
    fsSaveConfig(actorId, allGroups, nextSettings, 'owner')
      .then(() => showToast('تم حفظ تحديثات لوحة الشرف ومزامنتها على جميع الأجهزة.'))
      .catch((err) => {
        setState((prev) => ({ ...prev, settings: prevSettings }));
        reportSyncError(err);
      });
  };

  // --- Groups CRUD (Owner Assistant full control + real-time Firestore sync) ---
  const handleAddGroup = (groupName: string): boolean => {
    if (!currentUser || !isOwner) {
      showToast('إضافة المجموعات صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return false;
    }
    const clean = groupName.trim();
    if (!clean) return false;
    const exists = allGroups.some(
      (g) => g.trim().toLowerCase() === clean.toLowerCase()
    );
    if (exists) return false;
    const prevGroups = state.groups;
    const nextGroups = [...allGroups, clean];
    const actorId = currentUser.id;
    setState((prev) => ({
      ...prev,
      groups: nextGroups,
    }));
    fsSaveConfig(actorId, nextGroups, state.settings, 'owner')
      .then(() => showToast(`تم إنشاء المجموعة (${clean}) بنجاح.`))
      .catch((err) => {
        setState((prev) => ({ ...prev, groups: prevGroups }));
        reportSyncError(err);
      });
    return true;
  };

  const handleRenameGroup = (oldName: string, newName: string): boolean => {
    if (!currentUser || !isOwner) {
      showToast('تعديل المجموعات صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return false;
    }
    const cleanNew = newName.trim();
    if (!cleanNew) return false;
    const exists = allGroups.some(
      (g) =>
        g.trim().toLowerCase() === cleanNew.toLowerCase() &&
        g !== oldName
    );
    if (exists) return false;
    const nextGroups = allGroups.map((g) => (g === oldName ? cleanNew : g));
    const studentIds = state.accounts
      .filter((a) => a.role === 'student' && a.group === oldName)
      .map((a) => a.id);
    const announcementIds = state.announcements
      .filter((ann) => ann.targetGroup === oldName)
      .map((ann) => ann.id);
    const prevSnapshot = state;
    const actorId = currentUser.id;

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
      actorId,
      nextGroups,
      state.settings,
      cleanNew,
      studentIds,
      announcementIds
    )
      .then(() => showToast(`تم تعديل اسم المجموعة إلى (${cleanNew}).`))
      .catch((err) => {
        setState(prevSnapshot);
        reportSyncError(err);
      });
    return true;
  };

  const handleDeleteGroup = (groupName: string) => {
    if (!currentUser || !isOwner) {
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
    const actorId = currentUser.id;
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
        const prevSnapshot = state;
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
          actorId,
          remainingGroups,
          state.settings,
          studentIdsToMove,
          studentsInGroup.length > 0 ? fallbackGroup : undefined
        )
          .then(() => showToast(`تم حذف مجموعة (${groupName}).`, 'info'))
          .catch((err) => {
            setState(prevSnapshot);
            reportSyncError(err);
          });
      },
    });
  };

  // --- Grades CRUD (Verified Assistant only) ---
  const handleAddGrade = (payload: {
    studentId: string;
    examName: string;
    score: number;
    maxScore: number;
    date: string;
    notes?: string;
  }) => {
    if (!currentUser || !isAssistant) {
      showToast('إضافة الدرجات صلاحية خاصة بالمساعدين فقط.', 'error');
      return;
    }
    if (
      !payload.examName.trim() ||
      !Number.isFinite(payload.maxScore) ||
      payload.maxScore <= 0 ||
      !Number.isFinite(payload.score) ||
      payload.score < 0 ||
      payload.score > payload.maxScore
    ) {
      showToast('يرجى التأكد من صحة الدرجة واسم الامتحان.', 'error');
      return;
    }
    const newGrade: GradeRecord = {
      id: generateId('gr'),
      ...payload,
      examName: payload.examName.trim(),
    };
    const actorId = currentUser.id;
    setState((prev) => ({
      ...prev,
      grades: [newGrade, ...prev.grades],
    }));
    fsUpsertGrade(actorId, newGrade)
      .then(() => showToast('تم حفظ الدرجة ومزامنتها فوراً مع جميع الأجهزة.'))
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          grades: prev.grades.filter((g) => g.id !== newGrade.id),
        }));
        reportSyncError(err);
      });
  };

  const handleSaveEditedGrade = (updated: GradeRecord) => {
    if (!currentUser || !isAssistant) {
      showToast('تعديل الدرجات صلاحية خاصة بالمساعدين فقط.', 'error');
      setEditingGrade(null);
      return;
    }
    if (
      !updated.examName.trim() ||
      !Number.isFinite(updated.maxScore) ||
      updated.maxScore <= 0 ||
      !Number.isFinite(updated.score) ||
      updated.score < 0 ||
      updated.score > updated.maxScore
    ) {
      showToast('يرجى التأكد من صحة الدرجة المدخلة.', 'error');
      return;
    }
    const prevGrade = state.grades.find((g) => g.id === updated.id);
    const actorId = currentUser.id;
    setState((prev) => ({
      ...prev,
      grades: prev.grades.map((g) => (g.id === updated.id ? updated : g)),
    }));
    setEditingGrade(null);
    fsUpsertGrade(actorId, updated)
      .then(() => showToast('تم تحديث درجة الطالب بنجاح.'))
      .catch((err) => {
        if (prevGrade) {
          setState((prev) => ({
            ...prev,
            grades: prev.grades.map((g) => (g.id === prevGrade.id ? prevGrade : g)),
          }));
        }
        reportSyncError(err);
      });
  };

  const handleDeleteGrade = (grade: GradeRecord) => {
    if (!currentUser || !isAssistant) {
      showToast('حذف الدرجات صلاحية خاصة بالمساعدين فقط.', 'error');
      return;
    }
    const st = state.accounts.find((a) => a.id === grade.studentId);
    const actorId = currentUser.id;
    const prevGrade = grade;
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
        fsDeleteGrade(actorId, grade.id)
          .then(() => showToast('تم حذف الدرجة من السجل.', 'info'))
          .catch((err) => {
            setState((prev) => ({
              ...prev,
              grades: prev.grades.some((g) => g.id === prevGrade.id)
                ? prev.grades
                : [prevGrade, ...prev.grades],
            }));
            reportSyncError(err);
          });
      },
    });
  };

  // --- Attendance CRUD (Verified Assistant only) ---
  const handleRecordAttendance = (payload: {
    studentId: string;
    date: string;
    status: AttendanceStatus;
    notes?: string;
  }) => {
    if (!currentUser || !isAssistant) {
      showToast('تسجيل الحضور والغياب صلاحية خاصة بالمساعدين فقط.', 'error');
      return;
    }
    const st = state.accounts.find((a) => a.id === payload.studentId);
    const existing = state.attendance.find(
      (r) => r.studentId === payload.studentId && r.date === payload.date
    );
    const recordToSave: AttendanceRecord = existing
      ? { ...existing, status: payload.status, notes: payload.notes }
      : { id: generateId('att'), ...payload };
    const prevSnapshot = state.attendance;
    const actorId = currentUser.id;

    setState((prev) => {
      const idx = prev.attendance.findIndex((r) => r.id === recordToSave.id);
      if (idx >= 0) {
        const next = [...prev.attendance];
        next[idx] = recordToSave;
        return { ...prev, attendance: next };
      }
      return { ...prev, attendance: [recordToSave, ...prev.attendance] };
    });

    const label =
      payload.status === 'present'
        ? 'حاضر'
        : payload.status === 'absent'
        ? 'غائب'
        : 'مجاز';

    fsUpsertAttendance(actorId, recordToSave)
      .then(() =>
        showToast(
          `تم تسجيل (${st?.name || 'الطالب'}) كـ "${label}" بتاريخ ${payload.date}.`,
          payload.status === 'absent' ? 'info' : 'success'
        )
      )
      .catch((err) => {
        setState((prev) => ({ ...prev, attendance: prevSnapshot }));
        reportSyncError(err);
      });
  };

  const handleDeleteAttendance = (record: AttendanceRecord) => {
    if (!currentUser || !isAssistant) {
      showToast('حذف سجلات الحضور صلاحية خاصة بالمساعدين فقط.', 'error');
      return;
    }
    const actorId = currentUser.id;
    const prevRecord = record;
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
        fsDeleteAttendance(actorId, record.id)
          .then(() => showToast('تم حذف السجل بنجاح.', 'info'))
          .catch((err) => {
            setState((prev) => ({
              ...prev,
              attendance: prev.attendance.some((r) => r.id === prevRecord.id)
                ? prev.attendance
                : [prevRecord, ...prev.attendance],
            }));
            reportSyncError(err);
          });
      },
    });
  };

  // --- Settings (Verified Assistant only; preserves honorRoll server-side) ---
  const handleUpdateSettings = (settings: PlatformSettings) => {
    if (!currentUser || !isAssistant) {
      showToast('تحديث إعدادات المنصة صلاحية خاصة بالمساعدين فقط.', 'error');
      return;
    }
    const prevSettings = state.settings;
    const nextSettings: PlatformSettings = {
      ...settings,
      honorRoll: isOwner ? settings.honorRoll : state.settings.honorRoll,
    };
    const actorId = currentUser.id;
    setState((prev) => ({
      ...prev,
      settings: nextSettings,
    }));
    fsSaveConfig(actorId, allGroups, nextSettings, isOwner ? 'owner' : 'assistant')
      .then(() => showToast('تم تحديث شريط التنبيهات وموعد الامتحان الوزاري على جميع الأجهزة.'))
      .catch((err) => {
        setState((prev) => ({ ...prev, settings: prevSettings }));
        reportSyncError(err);
      });
  };

  // --- Announcements (Verified Teacher or Assistant only) ---
  const handleAddAnnouncement = (payload: {
    title: string;
    body: string;
    category: AnnouncementCategory;
    targetGroup: string;
  }) => {
    if (!currentUser || !canUseChat) {
      showToast('نشر التبليغات صلاحية خاصة بالأستاذ والمساعدين فقط.', 'error');
      return;
    }
    if (!payload.title.trim() || !payload.body.trim()) {
      showToast('يرجى كتابة عنوان التبليغ ونصه.', 'error');
      return;
    }
    const newAnn: Announcement = {
      id: generateId('ann'),
      title: payload.title.trim(),
      body: payload.body.trim(),
      category: payload.category,
      targetGroup: payload.targetGroup,
      authorId: currentUser.id,
      authorName: currentUser.name,
      authorRole: currentUser.role,
      createdAt: getTodayDateString(),
    };
    const actorId = currentUser.id;
    setState((prev) => ({
      ...prev,
      announcements: [newAnn, ...prev.announcements],
    }));
    fsUpsertAnnouncement(actorId, newAnn)
      .then(() =>
        showToast(
          payload.category === 'urgent'
            ? 'تم نشر التبليغ المهم وسيظهر فوراً في شريط الصفحة الرئيسية.'
            : payload.targetGroup === 'الكل'
            ? 'تم إرسال الإشعار لجميع الطلبة بنجاح.'
            : `تم إرسال الإشعار إلى مجموعة (${payload.targetGroup}).`
        )
      )
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          announcements: prev.announcements.filter((a) => a.id !== newAnn.id),
        }));
        reportSyncError(err);
      });
  };

  const handleDeleteAnnouncement = (ann: Announcement) => {
    if (!currentUser || !canUseChat) {
      showToast('حذف التبليغات صلاحية خاصة بالأستاذ والمساعدين فقط.', 'error');
      return;
    }
    const isOwnByTeacher =
      currentUser.role === 'teacher' &&
      ((ann.authorId && ann.authorId === currentUser.id) ||
        (!ann.authorId && ann.authorName === currentUser.name));
    if (!isAssistant && !isOwnByTeacher) {
      showToast('لا يمكنك حذف تبليغ قام بنشره مستخدم آخر.', 'error');
      return;
    }
    const actorId = currentUser.id;
    const prevAnn = ann;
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
        fsDeleteAnnouncement(actorId, ann.id)
          .then(() => showToast('تم حذف التبليغ.', 'info'))
          .catch((err) => {
            setState((prev) => ({
              ...prev,
              announcements: prev.announcements.some((a) => a.id === prevAnn.id)
                ? prev.announcements
                : [prevAnn, ...prev.announcements],
            }));
            reportSyncError(err);
          });
      },
    });
  };

  // --- Daily Exams Batch Publish (Verified Assistant only) ---
  const handlePublishDailyBatch = (payload: {
    examName: string;
    maxScore: number;
    date: string;
    group: string;
    entries: DailyGradeBatchItem[];
    notifyStudents: boolean;
  }) => {
    if (!currentUser || !isAssistant) {
      showToast('نشر دفعات الدرجات اليومية صلاحية خاصة بالمساعدين فقط.', 'error');
      return;
    }
    if (!payload.examName.trim() || !Number.isFinite(payload.maxScore) || payload.maxScore <= 0) {
      showToast('بيانات الامتحان غير صالحة.', 'error');
      return;
    }

    const upsertedGrades: GradeRecord[] = [];
    const nextGrades = [...state.grades];

    payload.entries.forEach((entry) => {
      if (!Number.isFinite(entry.score) || entry.score < 0 || entry.score > payload.maxScore) {
        return;
      }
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
          examName: payload.examName.trim(),
          score: entry.score,
          maxScore: payload.maxScore,
          date: payload.date,
          notes: entry.notes,
        };
        nextGrades.unshift(created);
        upsertedGrades.push(created);
      }
    });

    if (upsertedGrades.length === 0) {
      showToast('لا توجد درجات صالحة للنشر.', 'error');
      return;
    }

    const newAnnouncement: Announcement | undefined = payload.notifyStudents
      ? {
          id: generateId('ann'),
          title: `نشر نتائج: ${payload.examName.trim()}`,
          body: `تم نشر درجات (${payload.examName.trim()}) بتاريخ ${payload.date} لـ ${
            payload.group === 'الكل' ? 'جميع الطلبة' : payload.group
          } (الدرجة العظمى: ${payload.maxScore}). يرجى الدخول إلى تبويب «الدرجات» للاطلاع على نتيجتك.`,
          category: 'exam',
          targetGroup: payload.group,
          authorId: currentUser.id,
          authorName: currentUser.name,
          authorRole: currentUser.role,
          createdAt: getTodayDateString(),
        }
      : undefined;

    const prevSnapshot = state;
    const actorId = currentUser.id;
    setState((prev) => ({
      ...prev,
      grades: nextGrades,
      announcements: newAnnouncement
        ? [newAnnouncement, ...prev.announcements]
        : prev.announcements,
    }));

    fsUpsertGradesBatch(actorId, upsertedGrades, newAnnouncement)
      .then(() =>
        showToast(
          payload.notifyStudents
            ? `تم نشر (${upsertedGrades.length}) درجة ومزامنتها مع إرسال تبليغ للطلبة.`
            : `تم نشر (${upsertedGrades.length}) درجة ومزامنتها فوراً مع جميع الأجهزة.`
        )
      )
      .catch((err) => {
        setState(prevSnapshot);
        reportSyncError(err);
      });
  };

  const handleDeleteDailyBatch = (examName: string, date: string) => {
    if (!currentUser || !isAssistant) {
      showToast('حذف دفعات الدرجات صلاحية خاصة بالمساعدين فقط.', 'error');
      return;
    }
    const idsToDelete = state.grades
      .filter((g) => g.examName === examName && g.date === date)
      .map((g) => g.id);
    if (idsToDelete.length === 0) return;

    const actorId = currentUser.id;
    setPendingConfirm({
      title: 'حذف دفعة الامتحان',
      description: `هل أنت متأكد من حذف جميع درجات امتحان (${examName}) بتاريخ ${date} وعددها (${idsToDelete.length}) سجل؟`,
      confirmLabel: 'حذف الكل',
      destructive: true,
      onConfirm: () => {
        const prevGrades = state.grades;
        setState((prev) => ({
          ...prev,
          grades: prev.grades.filter(
            (g) => !(g.examName === examName && g.date === date)
          ),
        }));
        setPendingConfirm(null);
        fsDeleteGradesBatch(actorId, idsToDelete)
          .then(() => showToast(`تم حذف دفعة امتحان (${examName}).`, 'info'))
          .catch((err) => {
            setState((prev) => ({ ...prev, grades: prevGrades }));
            reportSyncError(err);
          });
      },
    });
  };

  const handleRequestResetData = () => {
    if (!currentUser || !isOwner) {
      showToast('استعادة البيانات صلاحية خاصة بالمساعد المالك (أحمد مالك).', 'error');
      return;
    }
    const actorId = currentUser.id;
    setPendingConfirm({
      title: 'استعادة البيانات التجريبية',
      description:
        'سيؤدي هذا الإجراء إلى مسح التعديلات الحالية في قاعدة البيانات السحابية والمحلية وإعادة تحميل الأسماء والمجموعات والدرجات والتبليغات الافتراضية. هل ترغب بالمتابعة؟',
      confirmLabel: 'نعم، استعادة الافتراضي',
      destructive: true,
      onConfirm: () => {
        const prevSnapshot = state;
        const fresh = resetPlatformState();
        setState(fresh);
        setPendingConfirm(null);
        fsResetAllData(actorId, fresh)
          .then(() => showToast('تمت استعادة البيانات التجريبية الافتراضية ومزامنتها.'))
          .catch((err) => {
            setState(prevSnapshot);
            savePlatformState(prevSnapshot);
            reportSyncError(err);
          });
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
        unreadChatCount={unreadChatCount}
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

        {activeTab === 'summaries' && (
          <SummariesView
            currentUser={currentUser}
            summaries={studySummaries}
            images={summaryImages}
            onSaveSummary={handleSaveSummary}
            onDeleteSummary={handleDeleteSummary}
            onError={(text) => showToast(text, 'error')}
          />
        )}

        {activeTab === 'chat' && canUseChat && (
          <ChatView
            currentUser={currentUser}
            accounts={state.accounts}
            messages={chatMessages}
            activeRoomId={activeChatRoomId}
            onSelectRoom={setActiveChatRoomId}
            readMap={chatReadMap}
            muted={chatMuted}
            onToggleMute={handleToggleChatMute}
            onSendMessage={handleSendChatMessage}
            onDeleteMessage={handleDeleteChatMessage}
            onError={(text) => showToast(text, 'error')}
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
