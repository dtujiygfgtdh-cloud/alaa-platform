import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Users,
  Layers,
  ClipboardList,
  CalendarCheck,
  Settings,
  Lock,
  Unlock,
  Plus,
  Trash2,
  Pencil,
  Eye,
  EyeOff,
  RotateCcw,
  Megaphone,
  CalendarClock,
  Send,
  Phone,
  MessageCircle,
  CheckCircle2,
  XCircle,
  Clock,
  Check,
  X,
  Copy,
  ShieldCheck,
  Trophy,
  Search,
} from 'lucide-react';
import {
  AdminSubTab,
  Announcement,
  AnnouncementCategory,
  AttendanceStatus,
  GradeRecord,
  HonorRollConfig,
  PlatformSettings,
  PlatformState,
  Role,
  StudentSummary,
  UserAccount,
} from '../types';
import {
  formatArabicDate,
  formatTelUrl,
  formatWhatsAppUrl,
  getAccountRoleLabel,
  getCategoryLabel,
  getTodayDateString,
  getUniqueGroups,
  isOwnerAssistant,
} from '../utils/storage';
import { ASSISTANT_DEFAULT_PASSWORD } from '../data/seedData';
import { HonorRollControl } from './HonorRollControl';

interface AdminPanelProps {
  currentUser: UserAccount;
  state: PlatformState;
  summaries: StudentSummary[];
  initialSubTab: AdminSubTab;
  onSubTabChange: (subTab: AdminSubTab) => void;
  onAddAccount: (payload: {
    name: string;
    code: string;
    password: string;
    role: Role;
    group?: string;
    parentPhone?: string;
  }) => boolean;
  onEditAccount: (account: UserAccount) => void;
  onToggleLock: (studentId: string, lock: boolean) => void;
  onUnlockAllLocked: () => void;
  onCopyCredentials: (account: UserAccount) => void;
  onDeleteAccount: (account: UserAccount) => void;
  onDeleteMultipleAccounts: (accounts: UserAccount[]) => void;
  onUpdateHonorRoll: (config: HonorRollConfig) => void;
  onAddGroup: (groupName: string) => boolean;
  onRenameGroup: (oldName: string, newName: string) => boolean;
  onDeleteGroup: (groupName: string) => void;
  onAddGrade: (payload: {
    studentId: string;
    examName: string;
    score: number;
    maxScore: number;
    date: string;
    notes?: string;
  }) => void;
  onEditGrade: (grade: GradeRecord) => void;
  onDeleteGrade: (grade: GradeRecord) => void;
  onRecordAttendance: (payload: {
    studentId: string;
    date: string;
    status: AttendanceStatus;
    notes?: string;
  }) => void;
  onUpdateSettings: (settings: PlatformSettings) => void;
  onAddAnnouncement: (payload: {
    title: string;
    body: string;
    category: AnnouncementCategory;
    targetGroup: string;
  }) => void;
  onDeleteAnnouncement: (ann: Announcement) => void;
  onRequestResetData: () => void;
}

export function AdminPanel({
  currentUser,
  state,
  summaries,
  initialSubTab,
  onSubTabChange,
  onAddAccount,
  onEditAccount,
  onToggleLock,
  onUnlockAllLocked,
  onCopyCredentials,
  onDeleteAccount,
  onDeleteMultipleAccounts,
  onUpdateHonorRoll,
  onAddGroup,
  onRenameGroup,
  onDeleteGroup,
  onAddGrade,
  onEditGrade,
  onDeleteGrade,
  onRecordAttendance,
  onUpdateSettings,
  onAddAnnouncement,
  onDeleteAnnouncement,
  onRequestResetData,
}: AdminPanelProps) {
  const isOwner = isOwnerAssistant(currentUser);
  const groups = useMemo(
    () => getUniqueGroups(state.accounts, state.groups),
    [state.accounts, state.groups]
  );
  const students = useMemo(
    () => state.accounts.filter((a) => a.role === 'student'),
    [state.accounts]
  );

  // Account management state
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all');
  const [groupFilter, setGroupFilter] = useState<string>('الكل');
  const [accountSearch, setAccountSearch] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);

  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newPassword, setNewPassword] = useState('123456');
  const [newRole, setNewRole] = useState<Role>('student');
  const [newGroup, setNewGroup] = useState(groups[0] || 'معهد النخبة');
  const [newPhone, setNewPhone] = useState('');
  const [accFormError, setAccFormError] = useState('');

  // Group management state
  const [newGroupName, setNewGroupName] = useState('');
  const [groupError, setGroupError] = useState('');
  const [editingGroupName, setEditingGroupName] = useState<string | null>(null);
  const [editingGroupDraft, setEditingGroupDraft] = useState('');

  // Grades management state
  const [gradeStudentId, setGradeStudentId] = useState(students[0]?.id || '');
  const [gradeExamName, setGradeExamName] = useState('');
  const [gradeScore, setGradeScore] = useState('');
  const [gradeMaxScore, setGradeMaxScore] = useState('100');
  const [gradeDate, setGradeDate] = useState(getTodayDateString());
  const [gradeNotes, setGradeNotes] = useState('');
  const [gradeFilterGroup, setGradeFilterGroup] = useState<string>('الكل');
  const [gradeError, setGradeError] = useState('');

  // Attendance recorder state
  const [attDate, setAttDate] = useState(getTodayDateString());
  const [attGroupFilter, setAttGroupFilter] = useState<string>('الكل');
  const [attNotesDraft, setAttNotesDraft] = useState<Record<string, string>>({});

  // Settings & Announcements state
  const [tickerText, setTickerText] = useState(state.settings.tickerText);
  const [examTitle, setExamTitle] = useState(state.settings.ministerialExamTitle);
  const [examDate, setExamDate] = useState(state.settings.ministerialExamDate);
  const [academicYear, setAcademicYear] = useState(state.settings.academicYear);

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annCategory, setAnnCategory] = useState<AnnouncementCategory>('urgent');
  const [annTargetGroup, setAnnTargetGroup] = useState('الكل');
  const [annError, setAnnError] = useState('');

  useEffect(() => {
    setTickerText(state.settings.tickerText);
    setExamTitle(state.settings.ministerialExamTitle);
    setExamDate(state.settings.ministerialExamDate);
    setAcademicYear(state.settings.academicYear);
  }, [state.settings]);

  useEffect(() => {
    if (!students.some((s) => s.id === gradeStudentId)) {
      setGradeStudentId(students[0]?.id || '');
    }
  }, [students, gradeStudentId]);

  useEffect(() => {
    if (groups.length > 0 && !groups.includes(newGroup)) {
      setNewGroup(groups[0]);
    }
  }, [groups, newGroup]);

  const summaryMap = useMemo(() => {
    const m = new Map<string, StudentSummary>();
    summaries.forEach((s) => m.set(s.student.id, s));
    return m;
  }, [summaries]);

  const studentMap = useMemo(() => {
    const m = new Map<string, UserAccount>();
    students.forEach((s) => m.set(s.id, s));
    return m;
  }, [students]);

  const filteredAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    return state.accounts.filter((a) => {
      if (roleFilter !== 'all' && a.role !== roleFilter) return false;
      if (
        groupFilter !== 'الكل' &&
        (a.role !== 'student' || a.group !== groupFilter)
      ) {
        return false;
      }
      if (q) {
        return (
          a.name.toLowerCase().includes(q) ||
          a.code.toLowerCase().includes(q) ||
          (a.parentPhone || '').includes(q)
        );
      }
      return true;
    });
  }, [state.accounts, roleFilter, groupFilter, accountSearch]);

  const lockedStudentsCount = students.filter((s) => s.isLocked).length;

  const deletableVisibleAccounts = useMemo(
    () =>
      isOwner
        ? filteredAccounts.filter(
            (a) => a.id !== currentUser.id && !isOwnerAssistant(a)
          )
        : [],
    [isOwner, filteredAccounts, currentUser.id]
  );

  const selectedDeletableAccounts = useMemo(
    () =>
      state.accounts.filter(
        (a) =>
          isOwner &&
          selectedAccountIds.includes(a.id) &&
          a.id !== currentUser.id &&
          !isOwnerAssistant(a)
      ),
    [state.accounts, selectedAccountIds, isOwner, currentUser.id]
  );

  const allVisibleSelected =
    deletableVisibleAccounts.length > 0 &&
    deletableVisibleAccounts.every((a) => selectedAccountIds.includes(a.id));

  const toggleSelectAccount = (id: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(deletableVisibleAccounts.map((a) => a.id));
      setSelectedAccountIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const merged = new Set([
        ...selectedAccountIds,
        ...deletableVisibleAccounts.map((a) => a.id),
      ]);
      setSelectedAccountIds(Array.from(merged));
    }
  };

  useEffect(() => {
    setSelectedAccountIds((prev) =>
      prev.filter((id) => state.accounts.some((a) => a.id === id))
    );
  }, [state.accounts]);

  const filteredAdminGrades = useMemo(() => {
    return [...state.grades]
      .filter((g) => {
        const st = studentMap.get(g.studentId);
        if (!st) return false;
        if (gradeFilterGroup !== 'الكل' && st.group !== gradeFilterGroup) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.grades, studentMap, gradeFilterGroup]);

  const attendanceStudents = useMemo(() => {
    return students.filter(
      (s) => attGroupFilter === 'الكل' || s.group === attGroupFilter
    );
  }, [students, attGroupFilter]);

  const handleCreateAccount = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newCode.trim() || !newPassword.trim()) {
      setAccFormError('يرجى إدخال الاسم الكامل، الكود التعريفي، وكلمة المرور.');
      return;
    }
    if (newRole === 'student' && !newGroup.trim()) {
      setAccFormError('يرجى اختيار المجموعة للطالب.');
      return;
    }
    const ok = onAddAccount({
      name: newName.trim(),
      code: newCode.trim().toUpperCase(),
      password: newPassword.trim(),
      role: newRole,
      group: newRole === 'student' ? newGroup.trim() : undefined,
      parentPhone: newRole === 'student' ? newPhone.trim() : undefined,
    });
    if (ok) {
      setNewName('');
      setNewCode('');
      setNewPhone('');
      setAccFormError('');
    } else {
      setAccFormError('الكود التعريفي مستخدم مسبقاً لحساب آخر. يرجى اختيار كود مختلف.');
    }
  };

  const handleCreateGroup = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) {
      setGroupError('يرجى كتابة اسم المجموعة.');
      return;
    }
    const ok = onAddGroup(trimmed);
    if (ok) {
      setNewGroupName('');
      setGroupError('');
    } else {
      setGroupError('هذه المجموعة موجودة مسبقاً.');
    }
  };

  const handleSaveRenameGroup = (oldName: string) => {
    const trimmed = editingGroupDraft.trim();
    if (!trimmed) {
      setGroupError('لا يمكن ترك اسم المجموعة فارغاً.');
      return;
    }
    if (trimmed === oldName) {
      setEditingGroupName(null);
      setGroupError('');
      return;
    }
    const ok = onRenameGroup(oldName, trimmed);
    if (ok) {
      setEditingGroupName(null);
      setGroupError('');
    } else {
      setGroupError('يوجد مجموعة أخرى بنفس الاسم.');
    }
  };

  const handleCreateGrade = (e: FormEvent) => {
    e.preventDefault();
    if (!gradeStudentId) {
      setGradeError('يرجى اختيار الطالب.');
      return;
    }
    if (!gradeExamName.trim()) {
      setGradeError('يرجى إدخال اسم الامتحان.');
      return;
    }
    const scoreNum = Number(gradeScore);
    const maxNum = Number(gradeMaxScore);
    if (Number.isNaN(maxNum) || maxNum <= 0) {
      setGradeError('يجب أن تكون الدرجة العظمى أكبر من صفر.');
      return;
    }
    if (
      gradeScore === '' ||
      Number.isNaN(scoreNum) ||
      scoreNum < 0 ||
      scoreNum > maxNum
    ) {
      setGradeError(`يرجى إدخال درجة صحيحة بين 0 و ${maxNum}.`);
      return;
    }
    onAddGrade({
      studentId: gradeStudentId,
      examName: gradeExamName.trim(),
      score: scoreNum,
      maxScore: maxNum,
      date: gradeDate,
      notes: gradeNotes.trim() || undefined,
    });
    setGradeScore('');
    setGradeNotes('');
    setGradeError('');
  };

  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      ...state.settings,
      tickerText: tickerText.trim(),
      ministerialExamTitle: examTitle.trim() || 'الامتحان الوزاري النهائي',
      ministerialExamDate: examDate,
      academicYear: academicYear.trim() || 'العام الدراسي 2026 - 2027',
    });
  };

  const handleCreateAnnouncement = (e: FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) {
      setAnnError('يرجى إدخال عنوان التبليغ ونص الرسالة.');
      return;
    }
    onAddAnnouncement({
      title: annTitle.trim(),
      body: annBody.trim(),
      category: annCategory,
      targetGroup: annTargetGroup,
    });
    setAnnTitle('');
    setAnnBody('');
    setAnnCategory('urgent');
    setAnnTargetGroup('الكل');
    setAnnError('');
  };

  const subTabs: {
    key: AdminSubTab;
    label: string;
    icon: typeof Users;
    count?: number;
  }[] = [
    {
      key: 'students',
      label: 'الحسابات المسجلة',
      icon: Users,
      count: lockedStudentsCount || undefined,
    },
    { key: 'groups', label: 'المجموعات', icon: Layers, count: groups.length },
    { key: 'grades', label: 'إدارة الدرجات', icon: ClipboardList },
    { key: 'attendance', label: 'تسجيل الحضور', icon: CalendarCheck },
    ...(isOwner
      ? [{ key: 'honor_roll' as AdminSubTab, label: 'لوحة الشرف', icon: Trophy }]
      : []),
    { key: 'settings', label: 'التبليغات والإعدادات', icon: Settings },
  ];

  const assistantsCount = state.accounts.filter((a) => a.role === 'assistant').length;

  return (
    <div className="space-y-3.5 animate-fade-in">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2.5 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white leading-tight">
            {isOwner ? 'لوحة المساعد المالك' : 'لوحة تحكم المساعد'}
          </h1>
          <p className="text-xs text-[#8E9BB0] mt-0.5">
            {isOwner
              ? 'صلاحيات كاملة لإضافة وحذف المساعدين والطلاب والأستاذ، إدارة المجموعات، الدرجات، الحضور، الإشعارات، وإعدادات المنصة.'
              : 'إدارة الدرجات والحضور والإشعارات وفك قفل حسابات الطلاب. إضافة وحذف الحسابات والمجموعات محصورة بالمساعد المالك (أحمد مالك).'}
          </p>
        </div>

        {isOwner && (
          <button
            type="button"
            onClick={onRequestResetData}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-[#8E9BB0] hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>استعادة البيانات التجريبية</span>
          </button>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div
        className="flex items-center gap-1.5 p-1 bg-[#111726] border border-white/[0.08] rounded-lg overflow-x-auto"
        role="tablist"
        aria-label="أقسام لوحة المساعد"
      >
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const active = initialSubTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSubTabChange(tab.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                active
                  ? 'bg-[#1C263D] text-white border-white/[0.12]'
                  : 'text-[#8E9BB0] hover:text-white hover:bg-white/[0.04] border-transparent'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#E5B338]' : ''}`}
                aria-hidden="true"
              />
              <span>{tab.label}</span>
              {tab.count ? (
                <span
                  className={`text-[11px] font-extrabold font-mono-num ${
                    active
                      ? 'text-[#E5B338]'
                      : tab.key === 'students'
                      ? 'text-[#EF4444]'
                      : 'text-[#8E9BB0]'
                  }`}
                >
                  ({tab.count})
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: ALL REGISTERED ACCOUNTS CONTROL (VARIATION 2 SPLIT-PANE) */}
      {initialSubTab === 'students' && (
        <div className="space-y-3">
          {/* 4-Column KPI Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="bg-[#111726] border border-white/[0.08] rounded-lg px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold text-[#8E9BB0]">إجمالي الحسابات</p>
                <p className="text-[10px] font-mono-num font-semibold text-[#4B5A75] uppercase">
                  TOTAL
                </p>
              </div>
              <p className="text-2xl font-black text-[#E5B338] font-mono-num leading-none">
                {state.accounts.length}
              </p>
            </div>

            <div className="bg-[#111726] border border-white/[0.08] rounded-lg px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold text-[#8E9BB0]">حسابات الطلاب</p>
                <p className="text-[10px] font-mono-num font-semibold text-[#4B5A75] uppercase">
                  STUDENTS
                </p>
              </div>
              <p className="text-2xl font-black text-[#60A5FA] font-mono-num leading-none">
                {students.length}
              </p>
            </div>

            <div className="bg-[#111726] border border-white/[0.08] rounded-lg px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold text-[#8E9BB0]">حسابات المساعدين</p>
                <p className="text-[10px] font-mono-num font-semibold text-[#4B5A75] uppercase">
                  STAFF
                </p>
              </div>
              <p className="text-2xl font-black text-[#34D399] font-mono-num leading-none">
                {assistantsCount}
              </p>
            </div>

            <div className="bg-[#111726] border border-white/[0.08] rounded-lg px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold text-[#8E9BB0]">حسابات مقفلة</p>
                <p className="text-[10px] font-mono-num font-semibold text-[#4B5A75] uppercase">
                  LOCKED
                </p>
              </div>
              <p className="text-2xl font-black text-[#EF4444] font-mono-num leading-none">
                {lockedStudentsCount}
              </p>
            </div>
          </section>

          {/* Split-Pane Layout: Add Form Aside (Right in RTL) + Expanded Table (Left in RTL) */}
          <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-3 items-start">
            {/* Compact Add Account Form Panel */}
            {isOwner ? (
              <section className="bg-[#111726] border border-white/[0.08] rounded-xl p-4">
                <h2 className="text-sm font-extrabold text-white flex items-center gap-2 mb-3 pb-2 border-b border-white/[0.08]">
                  <Plus className="w-4 h-4 text-[#E5B338]" aria-hidden="true" />
                  <span>إضافة حساب جديد</span>
                </h2>

                {accFormError && (
                  <div className="mb-3 p-2.5 rounded-md bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#FCA5A5] text-[11px] font-semibold">
                    {accFormError}
                  </div>
                )}

                <form onSubmit={handleCreateAccount} className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="col-span-2">
                      <label className="block text-[11px] font-bold text-[#8E9BB0] mb-1">
                        الاسم الكامل
                      </label>
                      <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="مثال: علي حسين الربيعي"
                        className="w-full px-2.5 py-1.5 text-xs bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-md focus:outline-none focus:border-[#E5B338]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#8E9BB0] mb-1">
                        الكود التعريفي
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={newCode}
                        onChange={(e) => setNewCode(e.target.value)}
                        placeholder={newRole === 'student' ? 'ST-111' : 'AT-ASST3'}
                        className="w-full px-2.5 py-1.5 text-xs text-right sm:text-left bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-md font-mono-num focus:outline-none focus:border-[#E5B338]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#8E9BB0] mb-1">
                        كلمة المرور
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={
                          newRole === 'assistant'
                            ? ASSISTANT_DEFAULT_PASSWORD
                            : newPassword
                        }
                        readOnly={newRole === 'assistant'}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className={`w-full px-2.5 py-1.5 text-xs text-right sm:text-left border border-white/[0.08] rounded-md font-mono-num focus:outline-none focus:border-[#E5B338] ${
                          newRole === 'assistant'
                            ? 'bg-[#151D30] text-[#8E9BB0] cursor-not-allowed'
                            : 'bg-[#0B101B] text-white'
                        }`}
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="block text-[11px] font-bold text-[#8E9BB0] mb-1">
                        نوع الحساب
                      </label>
                      <select
                        value={newRole}
                        onChange={(e) => {
                          const nextRole = e.target.value as Role;
                          setNewRole(nextRole);
                          setNewPassword(
                            nextRole === 'assistant'
                              ? ASSISTANT_DEFAULT_PASSWORD
                              : '123456'
                          );
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-[#0B101B] border border-white/[0.08] text-white rounded-md focus:outline-none focus:border-[#E5B338] cursor-pointer"
                      >
                        <option value="student">طالب</option>
                        <option value="assistant">مساعد (كلمة مرور موحدة)</option>
                        <option value="teacher">الأستاذ (مشاهدة وتبليغات)</option>
                      </select>
                    </div>

                    {newRole === 'student' && (
                      <>
                        <div className="col-span-2">
                          <label className="block text-[11px] font-bold text-[#8E9BB0] mb-1">
                            المجموعة
                          </label>
                          <select
                            value={newGroup}
                            onChange={(e) => setNewGroup(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs bg-[#0B101B] border border-white/[0.08] text-white rounded-md focus:outline-none focus:border-[#E5B338] cursor-pointer"
                          >
                            {groups.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="col-span-2">
                          <label className="block text-[11px] font-bold text-[#8E9BB0] mb-1">
                            هاتف ولي الأمر
                          </label>
                          <input
                            type="tel"
                            dir="ltr"
                            value={newPhone}
                            onChange={(e) => setNewPhone(e.target.value)}
                            placeholder="0770xxxxxxx"
                            className="w-full px-2.5 py-1.5 text-xs text-right sm:text-left bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-md font-mono-num focus:outline-none focus:border-[#E5B338]"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-md transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {newRole === 'student'
                        ? 'حفظ وإضافة الطالب'
                        : newRole === 'assistant'
                        ? 'إضافة المساعد'
                        : 'إضافة حساب الأستاذ'}
                    </span>
                  </button>
                </form>
              </section>
            ) : (
              <section className="bg-[#E5B338]/[0.07] border border-[#E5B338]/30 rounded-xl p-4 flex items-start gap-3">
                <ShieldCheck
                  className="w-5 h-5 text-[#E5B338] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="text-xs text-[#CBD5E1] leading-relaxed">
                  <p className="font-extrabold text-[#E5B338]">
                    إضافة وحذف الحسابات صلاحية خاصة بالمساعد المالك (أحمد مالك)
                  </p>
                  <p className="mt-1 text-[#8E9BB0]">
                    يمكنك الاطلاع على الحسابات المسجلة، فك قفل حسابات الطلاب، ونسخ بيانات دخول الطلبة.
                  </p>
                </div>
              </section>
            )}

            {/* Expanded Registered Accounts Table Panel */}
            <section className="bg-[#111726] border border-white/[0.08] rounded-xl overflow-hidden min-w-0">
              <div className="p-3 bg-black/20 border-b border-white/[0.08] flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 p-0.5 bg-[#0B101B] border border-white/[0.06] rounded-md">
                      {(
                        [
                          { key: 'all', label: 'الكل' },
                          { key: 'student', label: 'الطلاب' },
                          { key: 'assistant', label: 'المساعدون' },
                          { key: 'teacher', label: 'الأستاذ' },
                        ] as const
                      ).map((r) => (
                        <button
                          key={r.key}
                          type="button"
                          onClick={() => {
                            setRoleFilter(r.key);
                            if (r.key !== 'student' && r.key !== 'all') {
                              setGroupFilter('الكل');
                            }
                          }}
                          className={`px-2.5 py-1 text-[11px] font-bold rounded transition-colors cursor-pointer ${
                            roleFilter === r.key
                              ? 'bg-[#151D30] text-[#E5B338]'
                              : 'text-[#8E9BB0] hover:text-white'
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>

                    {(roleFilter === 'all' || roleFilter === 'student') && (
                      <select
                        value={groupFilter}
                        onChange={(e) => setGroupFilter(e.target.value)}
                        aria-label="تصفية حسب المجموعة"
                        className="px-2.5 py-1 text-[11px] font-bold bg-[#0B101B] border border-white/[0.08] rounded-md text-white cursor-pointer"
                      >
                        <option value="الكل">كل المجموعات</option>
                        {groups.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="relative flex-1 min-w-[180px] sm:max-w-[240px]">
                    <Search
                      className="w-3.5 h-3.5 text-[#4B5A75] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={accountSearch}
                      onChange={(e) => setAccountSearch(e.target.value)}
                      placeholder="بحث بالاسم أو الكود..."
                      className="w-full pr-8 pl-2.5 py-1.5 text-xs bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-md focus:outline-none focus:border-[#E5B338]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPasswords((p) => !p)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold text-[#CBD5E1] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {showPasswords ? (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {showPasswords ? 'إخفاء كلمات المرور' : 'إظهار كلمات المرور'}
                    </span>
                  </button>

                  {lockedStudentsCount > 0 && (
                    <button
                      type="button"
                      onClick={onUnlockAllLocked}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="font-mono-num">
                        فك قفل الكل ({lockedStudentsCount})
                      </span>
                    </button>
                  )}

                  {isOwner && selectedDeletableAccounts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteMultipleAccounts(selectedDeletableAccounts);
                        setSelectedAccountIds([]);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold text-white bg-[#EF4444] hover:bg-[#DC2626] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="font-mono-num">
                        حذف المحدد ({selectedDeletableAccounts.length})
                      </span>
                    </button>
                  )}

                  {isOwner && students.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteMultipleAccounts(students);
                        setSelectedAccountIds([]);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold text-[#EF4444] bg-[#EF4444]/10 hover:bg-[#EF4444]/20 border border-[#EF4444]/25 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>حذف كل الطلاب</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse min-w-[820px]">
                  <thead>
                    <tr className="bg-[#0C121E] border-b border-white/[0.08] text-[11px] font-bold text-[#8E9BB0]">
                      {isOwner && (
                        <th className="py-2.5 pr-3.5 pl-1 w-9">
                          <input
                            type="checkbox"
                            checked={allVisibleSelected}
                            disabled={deletableVisibleAccounts.length === 0}
                            onChange={toggleSelectAllVisible}
                            aria-label="تحديد جميع الحسابات القابلة للحذف"
                            className="w-3.5 h-3.5 accent-[#E5B338] rounded cursor-pointer disabled:opacity-35"
                          />
                        </th>
                      )}
                      <th className="py-2.5 px-4">الاسم والصلاحية</th>
                      <th className="py-2.5 px-3">الكود / كلمة المرور</th>
                      <th className="py-2.5 px-3">المجموعة</th>
                      <th className="py-2.5 px-3">ولي الأمر</th>
                      <th className="py-2.5 px-3">المعدل</th>
                      <th className="py-2.5 px-3">حالة القفل</th>
                      <th className="py-2.5 px-4 text-left">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] text-xs">
                    {filteredAccounts.length === 0 ? (
                      <tr>
                        <td
                          colSpan={isOwner ? 8 : 7}
                          className="py-12 text-center text-[#8E9BB0]"
                        >
                          لا توجد حسابات مطابقة للبحث.
                        </td>
                      </tr>
                    ) : (
                      filteredAccounts.map((acc) => {
                        const summary =
                          acc.role === 'student' ? summaryMap.get(acc.id) : undefined;
                        const isSelf = acc.id === currentUser.id;
                        const rowIsOwner = isOwnerAssistant(acc);
                        const canViewPassword = isOwner || acc.role === 'student';
                        const canDeleteRow = isOwner && !isSelf && !rowIsOwner;

                        return (
                          <tr
                            key={acc.id}
                            className={`transition-colors ${
                              rowIsOwner
                                ? 'bg-[#E5B338]/[0.05] hover:bg-[#E5B338]/[0.08]'
                                : acc.role === 'student' && acc.isLocked
                                ? 'bg-[#EF4444]/[0.05] hover:bg-[#EF4444]/[0.09]'
                                : 'hover:bg-[#151D30]/70'
                            }`}
                          >
                            {isOwner && (
                              <td className="py-3 pr-3.5 pl-1 w-9">
                                {canDeleteRow ? (
                                  <input
                                    type="checkbox"
                                    checked={selectedAccountIds.includes(acc.id)}
                                    onChange={() => toggleSelectAccount(acc.id)}
                                    aria-label={`تحديد حساب ${acc.name}`}
                                    className="w-3.5 h-3.5 accent-[#E5B338] rounded cursor-pointer"
                                  />
                                ) : (
                                  <span className="sr-only">غير قابل للحذف</span>
                                )}
                              </td>
                            )}
                            <td className="py-3 px-4">
                              <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                                <span>{acc.name}</span>
                                {isSelf && (
                                  <span className="text-[10px] font-bold text-[#E5B338]">
                                    (حسابك)
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center flex-wrap gap-1.5 mt-1">
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-bold rounded border ${
                                    rowIsOwner
                                      ? 'bg-[#E5B338]/15 text-[#E5B338] border-[#E5B338]/30'
                                      : acc.role === 'assistant'
                                      ? 'bg-[#34D399]/10 text-[#34D399] border-[#34D399]/25'
                                      : acc.role === 'teacher'
                                      ? 'bg-[#60A5FA]/10 text-[#60A5FA] border-[#60A5FA]/25'
                                      : 'bg-white/[0.05] text-[#CBD5E1] border-white/[0.08]'
                                  }`}
                                >
                                  {getAccountRoleLabel(acc)}
                                </span>
                                {acc.lastLoginAt && (
                                  <span className="text-[10px] text-[#4B5A75] font-mono-num">
                                    {acc.lastLoginAt}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                              <div className="font-bold text-white" dir="ltr">
                                {acc.code}
                              </div>
                              <div className="text-[11px] text-[#8E9BB0]" dir="ltr">
                                {showPasswords && canViewPassword
                                  ? acc.password
                                  : '••••••'}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-[#CBD5E1] whitespace-nowrap">
                              {acc.role === 'student'
                                ? acc.group || '—'
                                : 'إدارة / متابعة'}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              {acc.role === 'student' && acc.parentPhone ? (
                                <div className="flex items-center gap-1">
                                  <span
                                    dir="ltr"
                                    className="text-[11px] font-semibold text-[#CBD5E1] font-mono-num"
                                  >
                                    {acc.parentPhone}
                                  </span>
                                  <a
                                    href={formatTelUrl(acc.parentPhone)}
                                    className="p-1 rounded bg-white/[0.06] hover:bg-[#60A5FA]/20 text-[#CBD5E1] hover:text-[#60A5FA] transition-colors"
                                    aria-label={`اتصال بولي أمر ${acc.name}`}
                                  >
                                    <Phone className="w-3 h-3" />
                                  </a>
                                  <a
                                    href={formatWhatsAppUrl(acc.parentPhone)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1 rounded bg-[#34D399]/10 hover:bg-[#34D399]/25 text-[#34D399] transition-colors"
                                    aria-label={`واتساب ولي أمر ${acc.name}`}
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                  </a>
                                </div>
                              ) : (
                                <span className="text-[#4B5A75]">—</span>
                              )}
                            </td>
                            <td className="py-3 px-3 font-black text-[#E5B338] font-mono-num whitespace-nowrap">
                              {summary && summary.examCount > 0
                                ? `${summary.average.toFixed(1)}%`
                                : '—'}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              {acc.role !== 'student' ? (
                                <span className="text-[11px] font-semibold text-[#8E9BB0]">
                                  وصول مفتوح
                                </span>
                              ) : acc.isLocked ? (
                                <div className="flex items-center gap-2">
                                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#EF4444]">
                                    <Lock className="w-3 h-3" aria-hidden="true" />
                                    <span>مقفل</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onToggleLock(acc.id, false)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-extrabold text-black bg-[#E5B338] hover:brightness-105 rounded transition-all whitespace-nowrap cursor-pointer"
                                  >
                                    <Unlock className="w-3 h-3" aria-hidden="true" />
                                    <span>فك القفل</span>
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#34D399]">
                                    <Unlock className="w-3 h-3" aria-hidden="true" />
                                    <span>متاح</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onToggleLock(acc.id, true)}
                                    className="text-[10px] font-semibold text-[#8E9BB0] hover:text-[#E5B338] transition-colors cursor-pointer"
                                  >
                                    قفل يدوي
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-left whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1">
                                {canViewPassword && (
                                  <button
                                    type="button"
                                    onClick={() => onCopyCredentials(acc)}
                                    className="p-1.5 rounded text-[#8E9BB0] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                                    title="نسخ بيانات الدخول"
                                    aria-label={`نسخ بيانات دخول ${acc.name}`}
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {isOwner && (
                                  <button
                                    type="button"
                                    onClick={() => onEditAccount(acc)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#E2E8F0] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] rounded transition-colors cursor-pointer"
                                    title="تعديل بيانات الحساب"
                                  >
                                    <Pencil className="w-3 h-3" aria-hidden="true" />
                                    <span>تعديل</span>
                                  </button>
                                )}
                                {canDeleteRow && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteAccount(acc)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold text-[#EF4444] bg-[#EF4444]/10 hover:bg-[#EF4444]/20 border border-[#EF4444]/25 transition-colors cursor-pointer"
                                    title="حذف الحساب"
                                    aria-label={`حذف ${acc.name}`}
                                  >
                                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                                    <span>حذف</span>
                                  </button>
                                )}
                                {!isOwner && !canViewPassword && (
                                  <span className="text-[11px] text-[#4B5A75]">
                                    للمالك فقط
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* SECTION 2: GROUPS MANAGEMENT */}
      {initialSubTab === 'groups' && (
        <div className="space-y-4">
          {isOwner ? (
            <section className="bg-[#111726] border border-white/[0.08] rounded-xl p-5">
              <h2 className="text-base font-extrabold text-white mb-3 pb-2 border-b border-white/[0.08] flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#E5B338]" aria-hidden="true" />
                <span>إنشاء مجموعة جديدة</span>
              </h2>

              {groupError && (
                <div className="mb-3 p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#FCA5A5] text-xs font-semibold">
                  {groupError}
                </div>
              )}

              <form
                onSubmit={handleCreateGroup}
                className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
              >
                <div className="flex-1 max-w-md">
                  <label
                    htmlFor="new-group-name"
                    className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
                  >
                    اسم المجموعة (معهد، مدرسة، أو شعبة)
                  </label>
                  <input
                    id="new-group-name"
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="مثال: معهد الرواد - المجموعة المسائية"
                    className="w-full px-3.5 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338]"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>إضافة المجموعة</span>
                </button>
              </form>
            </section>
          ) : (
            <section className="bg-[#E5B338]/[0.07] border border-[#E5B338]/30 rounded-xl p-4 flex items-start gap-3">
              <ShieldCheck
                className="w-5 h-5 text-[#E5B338] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                <p className="font-extrabold text-[#E5B338]">
                  إضافة وتعديل وحذف المجموعات صلاحية خاصة بالمساعد المالك (أحمد مالك)
                </p>
                <p className="mt-0.5 text-[#8E9BB0]">
                  يمكنك تصفح المجموعات الحالية ومراجعة إحصائيات الطلاب داخل كل مجموعة.
                </p>
              </div>
            </section>
          )}

          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {groups.map((group) => {
              const groupStudents = students.filter((s) => s.group === group);
              const groupSummaries = groupStudents
                .map((s) => summaryMap.get(s.id))
                .filter((s): s is StudentSummary => Boolean(s && s.examCount > 0));
              const avg =
                groupSummaries.length > 0
                  ? (
                      groupSummaries.reduce((sum, s) => sum + s.average, 0) /
                      groupSummaries.length
                    ).toFixed(1)
                  : '—';
              const absCount = groupStudents.reduce(
                (sum, s) => sum + (summaryMap.get(s.id)?.absentCount || 0),
                0
              );
              const lockedInGroup = groupStudents.filter((s) => s.isLocked).length;
              const isEditing = editingGroupName === group;

              return (
                <article
                  key={group}
                  className="bg-[#111726] border border-white/[0.08] rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-white/[0.14] transition-colors"
                >
                  <div>
                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editingGroupDraft}
                          onChange={(e) => setEditingGroupDraft(e.target.value)}
                          className="flex-1 min-w-0 px-3 py-1.5 text-sm bg-[#0B101B] border border-[#E5B338] text-white rounded-lg focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveRenameGroup(group)}
                          className="p-2 rounded-lg bg-[#E5B338] text-black hover:brightness-105 cursor-pointer"
                          aria-label="حفظ الاسم الجديد"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGroupName(null);
                            setGroupError('');
                          }}
                          className="p-2 rounded-lg bg-white/[0.06] text-[#8E9BB0] hover:bg-white/[0.12] hover:text-white cursor-pointer"
                          aria-label="إلغاء التعديل"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-extrabold text-white">
                          {group}
                        </h3>
                        {isOwner && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGroupName(group);
                                setEditingGroupDraft(group);
                                setGroupError('');
                              }}
                              className="p-1.5 text-[#8E9BB0] hover:text-[#E5B338] hover:bg-white/[0.06] rounded-md transition-colors cursor-pointer"
                              title="تعديل اسم المجموعة"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteGroup(group)}
                              className="p-1.5 text-[#8E9BB0] hover:text-[#EF4444] hover:bg-[#EF4444]/10 rounded-md transition-colors cursor-pointer"
                              title="حذف المجموعة"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-4 pt-3 border-t border-white/[0.06] grid grid-cols-3 gap-2 text-center">
                      <div>
                        <p className="text-[11px] text-[#8E9BB0]">الطلاب</p>
                        <p className="text-lg font-black text-[#60A5FA] font-mono-num mt-0.5">
                          {groupStudents.length}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#8E9BB0]">المعدل</p>
                        <p className="text-lg font-black text-[#E5B338] font-mono-num mt-0.5">
                          {avg === '—' ? '—' : `${avg}%`}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#8E9BB0]">الغياب</p>
                        <p className="text-lg font-black text-[#EF4444] font-mono-num mt-0.5">
                          {absCount}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-white/[0.06]">
                    <span className="text-[#8E9BB0] font-mono-num">
                      {lockedInGroup > 0
                        ? `حسابات مقفلة: ${lockedInGroup}`
                        : 'لا توجد حسابات مقفلة'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRoleFilter('student');
                        setGroupFilter(group);
                        onSubTabChange('students');
                      }}
                      className="font-bold text-[#E5B338] hover:underline transition-colors cursor-pointer"
                    >
                      عرض طلاب المجموعة ←
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        </div>
      )}

      {/* SECTION 3: GRADES MANAGEMENT */}
      {initialSubTab === 'grades' && (
        <div className="space-y-4">
          <section className="bg-[#111726] border border-white/[0.08] rounded-xl p-5">
            <h2 className="text-base font-extrabold text-white mb-4 pb-2 border-b border-white/[0.08] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#E5B338]" aria-hidden="true" />
              <span>تسجيل درجة امتحان جديدة</span>
            </h2>

            {gradeError && (
              <div className="mb-4 p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#FCA5A5] text-xs font-semibold">
                {gradeError}
              </div>
            )}

            <form
              onSubmit={handleCreateGrade}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5 items-end"
            >
              <div className="lg:col-span-2">
                <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                  الطالب
                </label>
                <select
                  value={gradeStudentId}
                  onChange={(e) => setGradeStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg focus:outline-none focus:border-[#E5B338] cursor-pointer"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.group})
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                  اسم الامتحان
                </label>
                <input
                  type="text"
                  value={gradeExamName}
                  onChange={(e) => setGradeExamName(e.target.value)}
                  placeholder="مثال: الاختبار الأسبوعي الثالث"
                  className="w-full px-3.5 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                  الدرجة
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={gradeScore}
                  onChange={(e) => setGradeScore(e.target.value)}
                  placeholder="95"
                  className="w-full px-3 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-[#E5B338] font-bold rounded-lg font-mono-num focus:outline-none focus:border-[#E5B338]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                  من (العظمى)
                </label>
                <input
                  type="number"
                  min="1"
                  value={gradeMaxScore}
                  onChange={(e) => setGradeMaxScore(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg font-mono-num focus:outline-none focus:border-[#E5B338]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                  تاريخ الامتحان
                </label>
                <input
                  type="date"
                  value={gradeDate}
                  onChange={(e) => setGradeDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#0B101B] border border-white/[0.08] text-white rounded-lg font-mono-num focus:outline-none focus:border-[#E5B338]"
                />
              </div>

              <div className="sm:col-span-1 lg:col-span-3">
                <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                  ملاحظة (اختياري)
                </label>
                <input
                  type="text"
                  value={gradeNotes}
                  onChange={(e) => setGradeNotes(e.target.value)}
                  placeholder="مثال: إجابات مرتبة ومتكاملة"
                  className="w-full px-3.5 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338]"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-2 flex justify-end">
                <button
                  type="submit"
                  className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>حفظ الدرجة</span>
                </button>
              </div>
            </form>
          </section>

          <section className="bg-[#111726] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="p-4 bg-black/20 border-b border-white/[0.08] flex items-center justify-between gap-3 flex-wrap">
              <h3 className="text-sm sm:text-base font-extrabold text-white">
                تعديل وحذف الدرجات المسجلة
              </h3>
              <div className="flex items-center gap-1 p-1 bg-[#0B101B] border border-white/[0.06] rounded-lg overflow-x-auto">
                {['الكل', ...groups].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGradeFilterGroup(g)}
                    className={`px-3 py-1 text-xs font-bold rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                      gradeFilterGroup === g
                        ? 'bg-[#1C263D] text-[#E5B338]'
                        : 'text-[#8E9BB0] hover:text-white'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-[#0C121E] border-b border-white/[0.08] text-[11px] font-bold text-[#8E9BB0]">
                    <th className="py-3 px-5">الطالب</th>
                    <th className="py-3 px-4">المجموعة</th>
                    <th className="py-3 px-4">الامتحان</th>
                    <th className="py-3 px-4">التاريخ</th>
                    <th className="py-3 px-4">الدرجة</th>
                    <th className="py-3 px-4 text-left">تعديل / حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-sm">
                  {filteredAdminGrades.map((g) => {
                    const st = studentMap.get(g.studentId);
                    if (!st) return null;
                    return (
                      <tr key={g.id} className="hover:bg-[#151D30]/70">
                        <td className="py-3 px-5 font-bold text-white">{st.name}</td>
                        <td className="py-3 px-4 text-[#CBD5E1] text-xs whitespace-nowrap">
                          {st.group}
                        </td>
                        <td className="py-3 px-4 text-[#E2E8F0]">{g.examName}</td>
                        <td className="py-3 px-4 text-[#8E9BB0] text-xs font-mono-num whitespace-nowrap">
                          {formatArabicDate(g.date)}
                        </td>
                        <td className="py-3 px-4 font-black text-[#E5B338] font-mono-num whitespace-nowrap">
                          {g.score} / {g.maxScore}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditGrade(g)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-[#E2E8F0] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] rounded-md transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>تعديل</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteGrade(g)}
                              className="p-1.5 text-[#8E9BB0] hover:text-[#EF4444] hover:bg-[#EF4444]/10 rounded-md transition-colors cursor-pointer"
                              aria-label="حذف الدرجة"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 4: FAST ATTENDANCE RECORDER */}
      {initialSubTab === 'attendance' && (
        <section className="bg-[#111726] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 bg-black/20 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-extrabold text-white">
                تسجيل الحضور والغياب اليومي
              </h2>
              <p className="text-xs text-[#8E9BB0] mt-0.5">
                اختر التاريخ والمجموعة ثم انقر على حالة كل طالب لحفظها فوراً في السجل.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="att-date-picker"
                  className="text-xs font-bold text-[#8E9BB0] whitespace-nowrap"
                >
                  التاريخ:
                </label>
                <input
                  id="att-date-picker"
                  type="date"
                  value={attDate}
                  onChange={(e) => setAttDate(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-[#0B101B] border border-white/[0.08] text-white rounded-lg font-mono-num focus:outline-none focus:border-[#E5B338]"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#0B101B] border border-white/[0.06] rounded-lg overflow-x-auto">
                {['الكل', ...groups].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setAttGroupFilter(g)}
                    className={`px-3 py-1 text-xs font-bold rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                      attGroupFilter === g
                        ? 'bg-[#1C263D] text-[#E5B338]'
                        : 'text-[#8E9BB0] hover:text-white'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-[#0C121E] border-b border-white/[0.08] text-[11px] font-bold text-[#8E9BB0]">
                  <th className="py-3 px-5">الطالب</th>
                  <th className="py-3 px-4">المجموعة</th>
                  <th className="py-3 px-4">ملاحظة (اختياري)</th>
                  <th className="py-3 px-4">تحديد الحالة ليوم {attDate}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-sm">
                {attendanceStudents.map((student) => {
                  const existing = state.attendance.find(
                    (a) => a.studentId === student.id && a.date === attDate
                  );
                  const noteVal =
                    attNotesDraft[student.id] !== undefined
                      ? attNotesDraft[student.id]
                      : existing?.notes || '';

                  return (
                    <tr key={student.id} className="hover:bg-[#151D30]/70">
                      <td className="py-3 px-5">
                        <div className="font-bold text-white">{student.name}</div>
                        <div className="text-[11px] text-[#8E9BB0] font-mono-num">
                          {student.code}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#CBD5E1] text-xs whitespace-nowrap">
                        {student.group}
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          value={noteVal}
                          onChange={(e) =>
                            setAttNotesDraft((prev) => ({
                              ...prev,
                              [student.id]: e.target.value,
                            }))
                          }
                          placeholder="سبب الغياب أو ملاحظة..."
                          className="w-full min-w-[180px] px-3 py-1.5 text-xs bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-md focus:outline-none focus:border-[#E5B338]"
                        />
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onRecordAttendance({
                                studentId: student.id,
                                date: attDate,
                                status: 'present',
                                notes: noteVal.trim() || undefined,
                              })
                            }
                            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-md border transition-colors cursor-pointer ${
                              existing?.status === 'present'
                                ? 'bg-[#34D399] text-black border-[#34D399]'
                                : 'bg-[#0B101B] text-[#34D399] border-[#34D399]/30 hover:bg-[#34D399]/10'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>حاضر</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onRecordAttendance({
                                studentId: student.id,
                                date: attDate,
                                status: 'absent',
                                notes: noteVal.trim() || undefined,
                              })
                            }
                            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-md border transition-colors cursor-pointer ${
                              existing?.status === 'absent'
                                ? 'bg-[#EF4444] text-white border-[#EF4444]'
                                : 'bg-[#0B101B] text-[#EF4444] border-[#EF4444]/30 hover:bg-[#EF4444]/10'
                            }`}
                          >
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>غائب</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onRecordAttendance({
                                studentId: student.id,
                                date: attDate,
                                status: 'excused',
                                notes: noteVal.trim() || undefined,
                              })
                            }
                            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-md border transition-colors cursor-pointer ${
                              existing?.status === 'excused'
                                ? 'bg-[#E5B338] text-black border-[#E5B338]'
                                : 'bg-[#0B101B] text-[#E5B338] border-[#E5B338]/30 hover:bg-[#E5B338]/10'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>مجاز</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SECTION 4.5: HONOR ROLL CONTROL (OWNER ASSISTANT ONLY) */}
      {initialSubTab === 'honor_roll' && isOwner && (
        <HonorRollControl
          config={state.settings.honorRoll}
          students={students}
          summaries={summaries}
          groups={groups}
          onSaveHonorRoll={onUpdateHonorRoll}
        />
      )}

      {/* SECTION 5: TICKER, EXAM DATE & ANNOUNCEMENTS */}
      {initialSubTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-5 bg-[#111726] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <div className="pb-3 border-b border-white/[0.08]">
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                <CalendarClock
                  className="w-4 h-4 text-[#E5B338]"
                  aria-hidden="true"
                />
                <span>إعدادات الشريط والعداد الوزاري</span>
              </h2>
              <p className="text-xs text-[#8E9BB0] mt-0.5">
                تظهر التعديلات فوراً في الصفحة الرئيسية لجميع الطلبة.
              </p>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-3.5">
              <div>
                <label
                  htmlFor="ticker-editor"
                  className="flex items-center gap-1.5 text-xs font-bold text-[#8E9BB0] mb-1.5"
                >
                  <Megaphone className="w-3.5 h-3.5 text-[#E5B338]" aria-hidden="true" />
                  <span>نص شريط التنبيهات العاجل</span>
                </label>
                <textarea
                  id="ticker-editor"
                  rows={3}
                  value={tickerText}
                  onChange={(e) => setTickerText(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg leading-relaxed focus:outline-none focus:border-[#E5B338]"
                />
              </div>

              <div>
                <label
                  htmlFor="exam-title"
                  className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
                >
                  عنوان العداد التنازلي
                </label>
                <input
                  id="exam-title"
                  type="text"
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg focus:outline-none focus:border-[#E5B338]"
                />
              </div>

              <div>
                <label
                  htmlFor="exam-date"
                  className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
                >
                  تاريخ ووقت الامتحان الوزاري
                </label>
                <input
                  id="exam-date"
                  type="datetime-local"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg font-mono-num focus:outline-none focus:border-[#E5B338]"
                />
              </div>

              <div>
                <label
                  htmlFor="academic-year"
                  className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
                >
                  العام الدراسي
                </label>
                <input
                  id="academic-year"
                  type="text"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg focus:outline-none focus:border-[#E5B338]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all cursor-pointer"
              >
                حفظ وتحديث الصفحة الرئيسية
              </button>
            </form>
          </section>

          <div className="lg:col-span-7 space-y-4">
            <section className="bg-[#111726] border border-white/[0.08] rounded-xl p-5">
              <h2 className="text-base font-extrabold text-white flex items-center gap-2 mb-4 pb-2 border-b border-white/[0.08]">
                <Send className="w-4 h-4 text-[#E5B338]" aria-hidden="true" />
                <span>إرسال إشعار أو تبليغ للطلبة</span>
              </h2>

              {annError && (
                <div className="mb-3 p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#FCA5A5] text-xs font-semibold">
                  {annError}
                </div>
              )}

              <form onSubmit={handleCreateAnnouncement} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                    عنوان التبليغ
                  </label>
                  <input
                    type="text"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="مثال: تنبيه هام بشأن الامتحان القادم"
                    className="w-full px-3.5 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                      التصنيف
                    </label>
                    <select
                      value={annCategory}
                      onChange={(e) =>
                        setAnnCategory(e.target.value as AnnouncementCategory)
                      }
                      className="w-full px-3 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg focus:outline-none focus:border-[#E5B338] cursor-pointer"
                    >
                      <option value="urgent">عاجل ومهم (يظهر بالرئيسية)</option>
                      <option value="exam">امتحانات</option>
                      <option value="schedule">جداول</option>
                      <option value="general">عام</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                      الفئة المستهدفة
                    </label>
                    <select
                      value={annTargetGroup}
                      onChange={(e) => setAnnTargetGroup(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg focus:outline-none focus:border-[#E5B338] cursor-pointer"
                    >
                      <option value="الكل">جميع الطلبة (كل المجموعات)</option>
                      {groups.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                    نص الرسالة
                  </label>
                  <textarea
                    rows={3}
                    value={annBody}
                    onChange={(e) => setAnnBody(e.target.value)}
                    placeholder="اكتب تفاصيل التبليغ بوضوح للطلبة..."
                    className="w-full px-3.5 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg leading-relaxed focus:outline-none focus:border-[#E5B338]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2 text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all cursor-pointer"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {annTargetGroup === 'الكل'
                        ? 'إرسال لجميع الطلبة'
                        : `إرسال إلى ${annTargetGroup}`}
                    </span>
                  </button>
                </div>
              </form>
            </section>

            <section className="bg-[#111726] border border-white/[0.08] rounded-xl p-5">
              <h3 className="text-sm sm:text-base font-extrabold text-white mb-3 pb-2 border-b border-white/[0.08]">
                التبليغات المنشورة ({state.announcements.length})
              </h3>
              <div className="divide-y divide-white/[0.06]">
                {state.announcements.map((ann) => {
                  const meta = getCategoryLabel(ann.category);
                  return (
                    <div
                      key={ann.id}
                      className="py-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-[#8E9BB0] flex items-center flex-wrap gap-1.5 mb-0.5">
                          <span className={`font-bold ${meta.colorClass}`}>
                            {ann.category === 'urgent' ? 'عاجل ومهم' : meta.label}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {formatArabicDate(ann.createdAt)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {ann.targetGroup === 'الكل'
                              ? 'جميع الطلبة'
                              : ann.targetGroup}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-white truncate">
                          {ann.title}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteAnnouncement(ann)}
                        className="p-1.5 text-[#8E9BB0] hover:text-[#EF4444] hover:bg-[#EF4444]/10 rounded-md transition-colors shrink-0 cursor-pointer"
                        aria-label="حذف التبليغ"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
