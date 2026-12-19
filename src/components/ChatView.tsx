import { ChangeEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ImagePlus,
  Loader2,
  MessageSquare,
  Mic,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import { ChatMessage, ChatMessageType, UserAccount } from '../types';
import {
  ASSISTANTS_GROUP_ROOM_ID,
  MAX_AUDIO_DATA_URL_LENGTH,
  MAX_AUDIO_DURATION_SECONDS,
  blobToDataUrl,
  buildChatRoomsForUser,
  compressImageToDataUrl,
  countUnreadForRoom,
  formatAudioDuration,
  formatChatDayLabel,
  formatChatTime,
  getSenderBadgeText,
  pickSupportedAudioMimeType,
} from '../utils/chatHelpers';
import { isOwnerAssistant } from '../utils/storage';
import { ChatAudioPlayer } from './ChatAudioPlayer';

interface ChatViewProps {
  currentUser: UserAccount;
  accounts: UserAccount[];
  messages: ChatMessage[];
  activeRoomId: string;
  onSelectRoom: (roomId: string) => void;
  readMap: Record<string, string>;
  muted: boolean;
  onToggleMute: () => void;
  onSendMessage: (payload: {
    roomId: string;
    type: ChatMessageType;
    text?: string;
    imageData?: string;
    audioData?: string;
    audioDuration?: number;
  }) => Promise<boolean>;
  onDeleteMessage: (msg: ChatMessage) => void;
  onError: (text: string) => void;
}

export function ChatView({
  currentUser,
  accounts,
  messages,
  activeRoomId,
  onSelectRoom,
  readMap,
  muted,
  onToggleMute,
  onSendMessage,
  onDeleteMessage,
  onError,
}: ChatViewProps) {
  const isOwner = isOwnerAssistant(currentUser);
  const rooms = useMemo(
    () => buildChatRoomsForUser(currentUser, accounts),
    [currentUser, accounts]
  );

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) || rooms[0],
    [rooms, activeRoomId]
  );

  // Mobile pane state: false shows room list, true shows active thread
  const [mobileShowThread, setMobileShowThread] = useState(false);

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [pendingImage, setPendingImage] = useState<{
    dataUrl: string;
    name: string;
  } | null>(null);
  const [processingImage, setProcessingImage] = useState(false);
  const [sending, setSending] = useState(false);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartedAtRef = useRef<number>(0);
  const cancelRecordingRef = useRef<boolean>(false);

  // Lightbox preview for zoomed image
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Filter messages for active room
  const activeMessages = useMemo(() => {
    if (!activeRoom) return [];
    return messages.filter((m) => m.roomId === activeRoom.id);
  }, [messages, activeRoom]);

  // Group room items for sidebar
  const groupRoom = rooms.find((r) => r.id === ASSISTANTS_GROUP_ROOM_ID);
  const teacherRooms = rooms.filter(
    (r) => r.kind === 'direct' && r.peer?.role === 'teacher'
  );
  const assistantRooms = rooms.filter(
    (r) => r.kind === 'direct' && r.peer?.role === 'assistant'
  );

  // Auto-scroll to bottom when room changes or new message arrives
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeRoom?.id, activeMessages.length]);

  // Close lightbox on Escape key
  useEffect(() => {
    if (!zoomedImageUrl) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setZoomedImageUrl(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomedImageUrl]);

  // Stop & release microphone safely on unmount
  const releaseMediaResources = () => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      cancelRecordingRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      releaseMediaResources();
    };
  }, []);

  const getRoomLastMessage = (roomId: string): ChatMessage | undefined => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].roomId === roomId) return messages[i];
    }
    return undefined;
  };

  const getLastMessagePreview = (msg?: ChatMessage): string => {
    if (!msg) return 'لا توجد رسائل بعد';
    const prefix = msg.senderId === currentUser.id ? 'أنت: ' : `${msg.senderName.split(' ')[0]}: `;
    if (msg.type === 'image') return `${prefix}صورة مرفقة`;
    if (msg.type === 'audio') return `${prefix}تسجيل صوتي`;
    return `${prefix}${msg.text || ''}`;
  };

  const handleRoomPick = (roomId: string) => {
    onSelectRoom(roomId);
    setMobileShowThread(true);
  };

  // --- Image Attachment ---
  const handleImageFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProcessingImage(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setPendingImage({ dataUrl: compressed, name: file.name });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذرت معالجة الصورة.');
    } finally {
      setProcessingImage(false);
    }
  };

  // --- Send Text / Image ---
  const handleSend = async () => {
    if (!activeRoom || sending || processingImage || isRecording) return;
    const trimmed = draftText.trim();

    if (pendingImage) {
      setSending(true);
      const ok = await onSendMessage({
        roomId: activeRoom.id,
        type: 'image',
        imageData: pendingImage.dataUrl,
        text: trimmed || undefined,
      });
      setSending(false);
      if (ok) {
        setPendingImage(null);
        setDraftText('');
      }
      return;
    }

    if (!trimmed) return;
    setSending(true);
    const ok = await onSendMessage({
      roomId: activeRoom.id,
      type: 'text',
      text: trimmed,
    });
    setSending(false);
    if (ok) {
      setDraftText('');
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  // --- Voice Recording ---
  const startRecording = async () => {
    if (isRecording || sending || !activeRoom) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onError('متصفحك لا يدعم تسجيل الصوت أو أن الصلاحية غير متاحة.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      cancelRecordingRef.current = false;

      const mimeType = pickSupportedAudioMimeType();
      const options: MediaRecorderOptions = {
        audioBitsPerSecond: 24000,
        ...(mimeType ? { mimeType } : {}),
      };
      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const wasCancelled = cancelRecordingRef.current;
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - recordStartedAtRef.current) / 1000)
        );
        const chunks = audioChunksRef.current;
        const chosenType = recorder.mimeType || mimeType || 'audio/webm';
        releaseMediaResources();
        setIsRecording(false);
        setRecordingSeconds(0);

        if (wasCancelled || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: chosenType });
        try {
          const audioData = await blobToDataUrl(blob);
          if (audioData.length > MAX_AUDIO_DATA_URL_LENGTH) {
            onError(
              'حجم التسجيل الصوتي كبير جداً. يرجى تسجيل رسالة أقصر (أقل من 60 ثانية).'
            );
            return;
          }
          setSending(true);
          await onSendMessage({
            roomId: activeRoom.id,
            type: 'audio',
            audioData,
            audioDuration: durationSec,
          });
          setSending(false);
        } catch (err) {
          setSending(false);
          onError(
            err instanceof Error ? err.message : 'تعذر إرسال التسجيل الصوتي.'
          );
        }
      };

      recordStartedAtRef.current = Date.now();
      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);

      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartedAtRef.current) / 1000);
        setRecordingSeconds(elapsed);
        if (elapsed >= MAX_AUDIO_DURATION_SECONDS) {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
        }
      }, 400);
    } catch {
      releaseMediaResources();
      setIsRecording(false);
      onError('تعذر الوصول إلى المايكروفون. يرجى السماح بصلاحية المايكروفون في المتصفح.');
    }
  };

  const stopAndSendRecording = () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
      return;
    }
    cancelRecordingRef.current = false;
    mediaRecorderRef.current.stop();
  };

  const cancelRecording = () => {
    cancelRecordingRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      releaseMediaResources();
      setIsRecording(false);
      setRecordingSeconds(0);
    }
  };

  const renderRoomItem = (room: (typeof rooms)[number]) => {
    const isActive = activeRoom?.id === room.id;
    const unread = countUnreadForRoom(
      messages,
      room.id,
      currentUser.id,
      readMap[room.id]
    );
    const lastMsg = getRoomLastMessage(room.id);
    const isGroup = room.kind === 'group';
    const isTeacherPeer = room.peer?.role === 'teacher';

    return (
      <button
        key={room.id}
        type="button"
        onClick={() => handleRoomPick(room.id)}
        className={`w-full text-right p-3 rounded-xl border transition-all flex items-center gap-3 cursor-pointer ${
          isActive
            ? 'bg-[#1C263D] border-[#E5B338]/40'
            : 'bg-transparent border-transparent hover:bg-white/[0.04]'
        }`}
      >
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-black text-sm ${
            isGroup
              ? 'bg-[#E5B338] text-black'
              : isTeacherPeer
              ? 'bg-[#60A5FA]/20 text-[#60A5FA] border border-[#60A5FA]/30'
              : room.peer?.isOwner
              ? 'bg-[#E5B338]/20 text-[#E5B338] border border-[#E5B338]/30'
              : 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/25'
          }`}
        >
          {isGroup ? (
            <Users className="w-5 h-5" aria-hidden="true" />
          ) : (
            room.title.trim().charAt(0)
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs sm:text-sm font-extrabold truncate ${
                isActive ? 'text-white' : 'text-[#E2E8F0]'
              }`}
            >
              {room.title}
            </span>
            {lastMsg && (
              <span className="text-[10px] text-[#8E9BB0] font-mono-num shrink-0">
                {formatChatTime(lastMsg.createdAt)}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 mt-0.5">
            <span className="text-[11px] text-[#8E9BB0] truncate">
              {getLastMessagePreview(lastMsg)}
            </span>
            {unread > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#E5B338] text-black text-[10px] font-black font-mono-num flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(229,179,56,0.45)]">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-3.5 animate-fade-in">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2.5 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <MessageSquare className="w-6 h-6 text-[#E5B338]" aria-hidden="true" />
            <span>المراسلة الفورية الداخلية</span>
          </h1>
          <p className="text-xs text-[#8E9BB0] mt-0.5">
            غرفة جماعية للمساعدين ومراسلة مباشرة مع الأستاذ علاء طويرش — تدعم النصوص، الصور، والتسجيلات الصوتية.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            muted
              ? 'bg-white/[0.04] text-[#8E9BB0] border-white/[0.08] hover:text-white'
              : 'bg-[#E5B338]/10 text-[#E5B338] border-[#E5B338]/30 hover:bg-[#E5B338]/20'
          }`}
        >
          {muted ? (
            <>
              <VolumeX className="w-4 h-4" aria-hidden="true" />
              <span>صوت الإشعارات مكتوم</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              <span>صوت الإشعارات مفعّل</span>
            </>
          )}
        </button>
      </div>

      {/* Main Split Chat Panel */}
      <section className="grid grid-cols-1 lg:grid-cols-[320px_1fr] bg-[#111726] border border-white/[0.08] rounded-xl overflow-hidden h-[calc(100vh-230px)] min-h-[520px] max-h-[780px]">
        {/* Rooms Sidebar */}
        <aside
          className={`border-l border-white/[0.08] bg-[#0C121E]/70 flex flex-col min-h-0 ${
            mobileShowThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-3.5 border-b border-white/[0.08]">
            <p className="text-xs font-extrabold text-[#8E9BB0]">
              القنوات والمحادثات ({rooms.length})
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
            {/* Group Room */}
            {groupRoom && (
              <div className="space-y-1.5">
                <p className="px-2 text-[10px] font-bold text-[#4B5A75] uppercase">
                  الغرفة الجماعية
                </p>
                {renderRoomItem(groupRoom)}
              </div>
            )}

            {/* Direct Teacher Chat (for assistants) */}
            {teacherRooms.length > 0 && (
              <div className="space-y-1.5">
                <p className="px-2 text-[10px] font-bold text-[#4B5A75] uppercase">
                  الأستاذ (مباشر)
                </p>
                {teacherRooms.map(renderRoomItem)}
              </div>
            )}

            {/* Direct Assistants Chat */}
            {assistantRooms.length > 0 && (
              <div className="space-y-1.5">
                <p className="px-2 text-[10px] font-bold text-[#4B5A75] uppercase">
                  {currentUser.role === 'teacher'
                    ? 'محادثات المساعدين'
                    : 'زملاء المساعدين (مباشر)'}
                </p>
                {assistantRooms.map(renderRoomItem)}
              </div>
            )}

            {teacherRooms.length === 0 && assistantRooms.length === 0 && (
              <div className="mx-2 p-3 rounded-lg bg-[#0B101B] border border-white/[0.06] text-[11px] text-[#8E9BB0] leading-relaxed">
                عند إضافة حسابات الأستاذ أو مساعدين جدد، ستظهر محادثاتهم المباشرة هنا تلقائياً.
              </div>
            )}
          </div>
        </aside>

        {/* Active Conversation Pane */}
        <div
          className={`flex flex-col min-h-0 min-w-0 ${
            mobileShowThread ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {activeRoom && (
            <>
              {/* Active Room Header */}
              <div className="px-4 py-3 bg-black/20 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    className="lg:hidden p-1.5 rounded-lg text-[#8E9BB0] hover:text-white hover:bg-white/[0.08] cursor-pointer"
                    aria-label="العودة إلى قائمة المحادثات"
                  >
                    <ArrowRight className="w-5 h-5" />
                  </button>

                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-black ${
                      activeRoom.kind === 'group'
                        ? 'bg-[#E5B338] text-black'
                        : activeRoom.peer?.role === 'teacher'
                        ? 'bg-[#60A5FA]/20 text-[#60A5FA] border border-[#60A5FA]/30'
                        : 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/25'
                    }`}
                  >
                    {activeRoom.kind === 'group' ? (
                      <Users className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      activeRoom.title.trim().charAt(0)
                    )}
                  </div>

                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-black text-white truncate">
                      {activeRoom.title}
                    </h2>
                    <p className="text-[11px] text-[#8E9BB0] truncate">
                      {activeRoom.subtitle}
                    </p>
                  </div>
                </div>

                <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#8E9BB0] shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#E5B338]" aria-hidden="true" />
                  <span>محادثة خاصة للإدارة</span>
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[#090D14]/45">
                {activeMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6">
                    <div className="w-14 h-14 rounded-2xl bg-[#151D30] border border-white/[0.08] flex items-center justify-center mb-3">
                      <MessageSquare className="w-6 h-6 text-[#E5B338]" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-extrabold text-white">
                      ابدأ المحادثة الآن
                    </p>
                    <p className="text-xs text-[#8E9BB0] mt-1 max-w-xs">
                      يمكنك إرسال رسائل نصية فورية، صور معاينة عالية الوضوح، أو تسجيلات صوتية مباشرة.
                    </p>
                  </div>
                ) : (
                  activeMessages.map((msg, idx) => {
                    const isOwn = msg.senderId === currentUser.id;
                    const prev = idx > 0 ? activeMessages[idx - 1] : undefined;
                    const currentDay = formatChatDayLabel(msg.createdAt);
                    const prevDay = prev ? formatChatDayLabel(prev.createdAt) : '';
                    const showDayHeader = currentDay !== prevDay;
                    const canDelete = isOwn || isOwner;
                    const roleBadge = getSenderBadgeText(
                      msg.senderRole,
                      msg.senderIsOwner
                    );

                    return (
                      <div key={msg.id} className="space-y-2.5">
                        {showDayHeader && (
                          <div className="flex items-center justify-center my-2">
                            <span className="px-3 py-1 rounded-full bg-[#151D30] border border-white/[0.08] text-[10px] font-bold text-[#8E9BB0]">
                              {currentDay}
                            </span>
                          </div>
                        )}

                        <div
                          className={`flex flex-col ${
                            isOwn ? 'items-start' : 'items-end'
                          }`}
                        >
                          <div
                            className={`group relative max-w-[85%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 border ${
                              isOwn
                                ? 'bg-gradient-to-br from-[#E5B338] to-[#D4A127] text-black border-[#E5B338]/40 rounded-tr-sm'
                                : 'bg-[#151D30] text-[#F1F5F9] border-white/[0.08] rounded-tl-sm'
                            }`}
                          >
                            {/* Sender meta header */}
                            <div className="flex items-center justify-between gap-3 mb-1.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-[11px] font-black ${
                                    isOwn ? 'text-black' : 'text-white'
                                  }`}
                                >
                                  {isOwn ? 'أنت' : msg.senderName}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 text-[9px] font-extrabold rounded border ${
                                    isOwn
                                      ? 'bg-black/15 text-black border-black/15'
                                      : msg.senderRole === 'teacher'
                                      ? 'bg-[#60A5FA]/15 text-[#60A5FA] border-[#60A5FA]/30'
                                      : msg.senderIsOwner
                                      ? 'bg-[#E5B338]/15 text-[#E5B338] border-[#E5B338]/30'
                                      : 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/25'
                                  }`}
                                >
                                  {roleBadge}
                                </span>
                              </div>

                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteMessage(msg)}
                                  className={`opacity-70 sm:opacity-0 sm:group-hover:opacity-100 p-0.5 rounded transition-opacity cursor-pointer ${
                                    isOwn
                                      ? 'text-black/70 hover:text-black'
                                      : 'text-[#8E9BB0] hover:text-[#EF4444]'
                                  }`}
                                  title="حذف الرسالة"
                                  aria-label="حذف الرسالة"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            {/* Body by message type */}
                            {msg.type === 'image' && msg.imageData && (
                              <button
                                type="button"
                                onClick={() => setZoomedImageUrl(msg.imageData || null)}
                                className="relative block rounded-xl overflow-hidden border border-black/15 mb-1.5 group/img cursor-zoom-in"
                                aria-label="تكبير الصورة"
                              >
                                <img
                                  src={msg.imageData}
                                  alt="صورة مرفقة في المحادثة"
                                  className="max-h-72 w-auto max-w-full object-cover rounded-xl"
                                />
                                <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-black/70 text-white text-[10px] font-bold opacity-0 group-hover/img:opacity-100 transition-opacity">
                                  <ZoomIn className="w-3 h-3" />
                                  <span>تكبير</span>
                                </span>
                              </button>
                            )}

                            {msg.type === 'audio' && msg.audioData && (
                              <div className="mb-1">
                                <ChatAudioPlayer
                                  src={msg.audioData}
                                  initialDuration={msg.audioDuration}
                                  isOwn={isOwn}
                                />
                              </div>
                            )}

                            {msg.text && (
                              <p
                                className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${
                                  isOwn ? 'font-semibold text-black' : 'text-[#F1F5F9]'
                                }`}
                              >
                                {msg.text}
                              </p>
                            )}

                            {/* Time footer */}
                            <div
                              className={`mt-1 text-[10px] font-mono-num text-left ${
                                isOwn ? 'text-black/65 font-bold' : 'text-[#8E9BB0]'
                              }`}
                            >
                              {formatChatTime(msg.createdAt)}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Pending Image Preview Strip */}
              {pendingImage && (
                <div className="px-4 py-2.5 bg-[#0C121E] border-t border-white/[0.08] flex items-center gap-3">
                  <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-[#E5B338]/40 shrink-0">
                    <img
                      src={pendingImage.dataUrl}
                      alt="معاينة الصورة قبل الإرسال"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      {pendingImage.name}
                    </p>
                    <p className="text-[11px] text-[#8E9BB0]">
                      جاهزة للإرسال — يمكنك إضافة تعليق نصي أدناه أو الإرسال مباشرة.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingImage(null)}
                    className="p-1.5 rounded-lg text-[#8E9BB0] hover:text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                    aria-label="إلغاء إرفاق الصورة"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Composer Area */}
              <div className="p-3 bg-[#0C121E] border-t border-white/[0.08] shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileChange}
                  className="hidden"
                />

                {isRecording ? (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444] animate-pulse" />
                      <span className="text-xs sm:text-sm font-bold text-white">
                        جاري التسجيل الصوتي...
                      </span>
                      <span className="text-xs font-black font-mono-num text-[#FCA5A5]">
                        {formatAudioDuration(recordingSeconds)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={cancelRecording}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-[#FCA5A5] bg-white/[0.06] hover:bg-white/[0.12] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>إلغاء</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopAndSendRecording}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>إرسال الصوت</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-end gap-2">
                    {/* Attach Image */}
                    <button
                      type="button"
                      disabled={processingImage || sending}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-10 h-10 rounded-xl bg-[#151D30] hover:bg-[#1C263D] border border-white/[0.08] text-[#CBD5E1] hover:text-[#E5B338] flex items-center justify-center shrink-0 transition-colors disabled:opacity-50 cursor-pointer"
                      title="إرفاق صورة"
                      aria-label="إرفاق صورة"
                    >
                      {processingImage ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ImagePlus className="w-4 h-4" />
                      )}
                    </button>

                    {/* Record Voice */}
                    <button
                      type="button"
                      disabled={sending || Boolean(pendingImage)}
                      onClick={startRecording}
                      className="w-10 h-10 rounded-xl bg-[#151D30] hover:bg-[#1C263D] border border-white/[0.08] text-[#CBD5E1] hover:text-[#34D399] flex items-center justify-center shrink-0 transition-colors disabled:opacity-40 cursor-pointer"
                      title="تسجيل رسالة صوتية"
                      aria-label="تسجيل رسالة صوتية"
                    >
                      <Mic className="w-4 h-4" />
                    </button>

                    {/* Text Input */}
                    <textarea
                      rows={1}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={
                        pendingImage
                          ? 'أضف تعليقاً على الصورة (اختياري)...'
                          : 'اكتب رسالتك هنا... (Enter للإرسال)'
                      }
                      className="flex-1 min-w-0 max-h-28 px-3.5 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] rounded-xl text-white placeholder:text-[#4B5A75] focus:outline-none focus:border-[#E5B338] resize-none leading-snug"
                    />

                    {/* Send Button */}
                    <button
                      type="button"
                      disabled={
                        sending ||
                        processingImage ||
                        (!draftText.trim() && !pendingImage)
                      }
                      onClick={() => void handleSend()}
                      className="h-10 px-4 rounded-xl bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 text-black font-extrabold text-xs inline-flex items-center gap-1.5 shrink-0 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      aria-label="إرسال الرسالة"
                    >
                      {sending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Send className="w-4 h-4" aria-hidden="true" />
                          <span className="hidden sm:inline">إرسال</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Full-screen Image Zoom Lightbox */}
      {zoomedImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="معاينة الصورة المكبّرة"
          onClick={() => setZoomedImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImageUrl(null)}
            className="absolute top-4 left-4 w-10 h-10 rounded-full bg-[#111726] border border-white/[0.15] text-white hover:text-[#E5B338] flex items-center justify-center cursor-pointer"
            aria-label="إغلاق المعاينة"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomedImageUrl}
            alt="صورة مكبّرة"
            className="max-w-[95vw] max-h-[90vh] object-contain rounded-xl border border-white/[0.1] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
