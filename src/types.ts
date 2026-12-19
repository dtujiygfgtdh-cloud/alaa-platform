export type Role = 'teacher' | 'assistant' | 'student';

export type TabKey = 'home' | 'grades' | 'daily_grades' | 'attendance' | 'announcements' | 'summaries' | 'chat' | 'admin';

export type AdminSubTab = 'students' | 'groups' | 'grades' | 'attendance' | 'honor_roll' | 'settings';

export type AttendanceStatus = 'present' | 'absent' | 'excused';

export type AnnouncementCategory = 'urgent' | 'exam' | 'schedule' | 'general';

export type ChatMessageType = 'text' | 'image' | 'audio';

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: Role;
  senderIsOwner?: boolean;
  type: ChatMessageType;
  text?: string;
  imageData?: string;
  audioData?: string;
  audioDuration?: number;
  createdAt: string; // ISO timestamp
}

export interface SummaryImage {
  id: string;
  summaryId: string;
  order: number;
  dataUrl: string;
  fileName: string;
}

export interface StudySummary {
  id: string;
  title: string;
  chapter: string;
  description?: string;
  imageIds: string[];
  authorId: string;
  authorName: string;
  authorRole: Role;
  createdAt: string; // ISO timestamp
  updatedAt?: string; // ISO timestamp
}

export interface UserAccount {
  id: string;
  code: string;
  password: string;
  name: string;
  role: Role;
  isOwner?: boolean;
  group?: string;
  parentPhone?: string;
  isLocked: boolean;
  lastLoginAt?: string;
  createdAt: string;
}

export interface GradeRecord {
  id: string;
  studentId: string;
  examName: string;
  score: number;
  maxScore: number;
  date: string;
  notes?: string;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  date: string;
  status: AttendanceStatus;
  notes?: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  authorId?: string;
  authorName: string;
  authorRole: Role;
  createdAt: string;
  targetGroup: string; // 'الكل' or specific group name
}

export interface HonorRollEntry {
  id: string;
  studentId?: string;
  name: string;
  group: string;
  scoreLabel: string;
  note?: string;
}

export interface HonorRollConfig {
  mode: 'auto' | 'manual';
  visible: boolean;
  title: string;
  subtitle: string;
  entries: HonorRollEntry[];
}

export interface PlatformSettings {
  tickerText: string;
  ministerialExamTitle: string;
  ministerialExamDate: string; // ISO local datetime string YYYY-MM-DDTHH:mm
  academicYear: string;
  honorRoll?: HonorRollConfig;
}

export interface PlatformState {
  accounts: UserAccount[];
  groups: string[];
  grades: GradeRecord[];
  attendance: AttendanceRecord[];
  announcements: Announcement[];
  settings: PlatformSettings;
}

export interface StudentSummary {
  student: UserAccount;
  average: number;
  examCount: number;
  highestScore: number;
  lowestScore: number;
  presentCount: number;
  absentCount: number;
  excusedCount: number;
}
