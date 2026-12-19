import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Images,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { StudySummary, SummaryImage, UserAccount } from '../types';
import { formatArabicDate, getRoleLabel } from '../utils/storage';
import {
  PRESET_CHAPTERS,
  SummaryFormDraftImage,
  SummaryFormModal,
} from './SummaryFormModal';

interface SummariesViewProps {
  currentUser: UserAccount;
  summaries: StudySummary[];
  images: SummaryImage[];
  onSaveSummary: (payload: {
    summaryId?: string;
    title: string;
    chapter: string;
    description?: string;
    images: SummaryFormDraftImage[];
  }) => Promise<boolean>;
  onDeleteSummary: (summary: StudySummary) => void;
  onError: (text: string) => void;
}

export function SummariesView({
  currentUser,
  summaries,
  images,
  onSaveSummary,
  onDeleteSummary,
  onError,
}: SummariesViewProps) {
  const canManage =
    currentUser.role === 'teacher' || currentUser.role === 'assistant';

  const [selectedChapter, setSelectedChapter] = useState<string>('الكل');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Form Modal state (teacher & assistants only)
  const [formOpen, setFormOpen] = useState(false);
  const [editingSummary, setEditingSummary] = useState<StudySummary | null>(null);

  // Lightbox viewer state (open to everyone including students)
  const [viewerSummary, setViewerSummary] = useState<StudySummary | null>(null);
  const [viewerIndex, setViewerIndex] = useState(0);

  // Index images by summaryId sorted by order
  const imagesBySummary = useMemo(() => {
    const map = new Map<string, SummaryImage[]>();
    images.forEach((img) => {
      const list = map.get(img.summaryId) || [];
      list.push(img);
      map.set(img.summaryId, list);
    });
    map.forEach((list, key) => {
      map.set(
        key,
        [...list].sort((a, b) => a.order - b.order)
      );
    });
    return map;
  }, [images]);

  // Dynamic ordered list of chapters that have summaries
  const availableChapters = useMemo(() => {
    const set = new Set<string>();
    summaries.forEach((s) => {
      if (s.chapter.trim()) set.add(s.chapter.trim());
    });
    const list = Array.from(set);
    return list.sort((a, b) => {
      const ia = PRESET_CHAPTERS.indexOf(a);
      const ib = PRESET_CHAPTERS.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, 'ar');
    });
  }, [summaries]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summaries.filter((s) => {
      if (selectedChapter !== 'الكل' && s.chapter !== selectedChapter) {
        return false;
      }
      if (q) {
        return (
          s.title.toLowerCase().includes(q) ||
          s.chapter.toLowerCase().includes(q) ||
          (s.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [summaries, selectedChapter, searchQuery]);

  // Group filtered summaries by chapter for clean organized display
  const groupedByChapter = useMemo(() => {
    const map = new Map<string, StudySummary[]>();
    filteredSummaries.forEach((s) => {
      const list = map.get(s.chapter) || [];
      list.push(s);
      map.set(s.chapter, list);
    });
    const entries = Array.from(map.entries());
    return entries.sort(([a], [b]) => {
      const ia = PRESET_CHAPTERS.indexOf(a);
      const ib = PRESET_CHAPTERS.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, 'ar');
    });
  }, [filteredSummaries]);

  const viewerImages = viewerSummary
    ? imagesBySummary.get(viewerSummary.id) || []
    : [];
  const activeViewerImage = viewerImages[viewerIndex];

  // Keyboard navigation in lightbox
  useEffect(() => {
    if (!viewerSummary) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setViewerSummary(null);
      } else if (e.key === 'ArrowLeft' && viewerImages.length > 1) {
        setViewerIndex((i) => (i + 1) % viewerImages.length);
      } else if (e.key === 'ArrowRight' && viewerImages.length > 1) {
        setViewerIndex((i) => (i - 1 + viewerImages.length) % viewerImages.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewerSummary, viewerImages.length]);

  const handleOpenCreate = () => {
    if (!canManage) return;
    setEditingSummary(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (summary: StudySummary) => {
    if (!canManage) return;
    setEditingSummary(summary);
    setFormOpen(true);
  };

  const handleOpenViewer = (summary: StudySummary, startIndex = 0) => {
    setViewerSummary(summary);
    setViewerIndex(startIndex);
  };

  const handleDownloadImage = (img: SummaryImage, title: string, index: number) => {
    const safeImageRe = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;
    if (!img.dataUrl || !safeImageRe.test(img.dataUrl)) {
      onError('تعذر حفظ الصورة لأن صيغتها غير آمنة أو غير مدعومة.');
      return;
    }
    const safeTitle = title
      .trim()
      .replace(/[\\/:*?"<>|]/g, '-')
      .slice(0, 50);
    const link = document.createElement('a');
    link.href = img.dataUrl;
    link.download = `${safeTitle || 'summary'}-${index + 1}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-[#E5B338]" aria-hidden="true" />
            <span>الملخصات الدراسية</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#8E9BB0] mt-1">
            {canManage
              ? 'إضافة وتعديل وحذف الملخصات الدراسية المصوّرة وتنظيمها حسب الفصول لتظهر للطلبة فوراً.'
              : 'تصفّح الملخصات الدراسية مرتبة حسب الفصول، واضغط على أي صورة لتكبيرها أو حفظها على جهازك.'}
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>إضافة ملخص جديد</span>
          </button>
        )}
      </div>

      {/* Filter & Search Toolbar */}
      <section className="bg-[#111726] border border-white/[0.08] rounded-xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 p-1 bg-[#0B101B] border border-white/[0.06] rounded-lg overflow-x-auto"
          role="tablist"
          aria-label="تصفية الملخصات حسب الفصل"
        >
          {['الكل', ...availableChapters].map((ch) => {
            const active = selectedChapter === ch;
            return (
              <button
                key={ch}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedChapter(ch)}
                className={`px-3 py-1.5 text-xs font-bold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1C263D] text-[#E5B338]'
                    : 'text-[#8E9BB0] hover:text-white'
                }`}
              >
                {ch}
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 sm:max-w-xs lg:mr-auto">
          <Search
            className="w-4 h-4 text-[#4B5A75] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث بعنوان الملخص أو الفصل..."
            className="w-full pr-9 pl-3 py-2 text-xs sm:text-sm bg-[#0B101B] border border-white/[0.08] rounded-lg text-white placeholder:text-[#4B5A75] focus:outline-none focus:border-[#E5B338]"
          />
        </div>
      </section>

      {/* Empty State */}
      {groupedByChapter.length === 0 ? (
        <section className="bg-[#111726] border border-white/[0.08] rounded-xl py-16 px-6 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#151D30] border border-white/[0.08] flex items-center justify-center mb-3">
            <BookOpen className="w-6 h-6 text-[#E5B338]" aria-hidden="true" />
          </div>
          <p className="text-base font-extrabold text-white">
            {summaries.length === 0
              ? 'لا توجد ملخصات منشورة حتى الآن'
              : 'لا توجد ملخصات مطابقة لبحثك'}
          </p>
          <p className="text-xs sm:text-sm text-[#8E9BB0] mt-1">
            {canManage
              ? 'ابدأ بنشر أول ملخص دراسي مع صوره ليظهر لجميع الطلبة مباشرة.'
              : 'سيتم نشر الملخصات الدراسية من قبل الأستاذ علاء طويرش والمساعدين قريباً.'}
          </p>
          {canManage && summaries.length === 0 && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>إضافة أول ملخص</span>
            </button>
          )}
        </section>
      ) : (
        <div className="space-y-6">
          {groupedByChapter.map(([chapterName, chapterItems]) => (
            <section key={chapterName} className="space-y-3">
              {/* Chapter Heading */}
              <div className="flex items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-2 h-5 rounded-sm bg-[#E5B338] shadow-[0_0_8px_rgba(229,179,56,0.5)]"
                    aria-hidden="true"
                  />
                  <h2 className="text-base sm:text-lg font-black text-white">
                    {chapterName}
                  </h2>
                  <span className="px-2 py-0.5 text-[11px] font-bold font-mono-num rounded-md bg-[#111726] border border-white/[0.08] text-[#8E9BB0]">
                    {chapterItems.length}
                  </span>
                </div>
              </div>

              {/* Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {chapterItems.map((summary) => {
                  const sImages = imagesBySummary.get(summary.id) || [];
                  const cover = sImages[0];
                  const extraCount = Math.max(0, sImages.length - 1);

                  return (
                    <article
                      key={summary.id}
                      className="bg-[#111726] border border-white/[0.08] hover:border-[#E5B338]/35 rounded-xl overflow-hidden flex flex-col transition-colors"
                    >
                      {/* Cover Preview */}
                      <button
                        type="button"
                        onClick={() => cover && handleOpenViewer(summary, 0)}
                        className="relative block w-full h-52 bg-[#0B101B] overflow-hidden group cursor-zoom-in text-right"
                        aria-label={`فتح ملخص ${summary.title}`}
                      >
                        {cover ? (
                          <img
                            src={cover.dataUrl}
                            alt={summary.title}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#4B5A75] text-xs font-bold">
                            جاري تحميل الصور...
                          </div>
                        )}

                        <div className="absolute inset-0 bg-gradient-to-t from-[#090D14]/85 via-transparent to-transparent pointer-events-none" />

                        <div className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-[#090D14]/85 border border-white/[0.12] text-[10px] font-bold text-[#E5B338]">
                          {summary.chapter}
                        </div>

                        {sImages.length > 0 && (
                          <div className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#090D14]/85 border border-white/[0.12] text-[11px] font-bold text-white font-mono-num">
                            <Images className="w-3.5 h-3.5 text-[#E5B338]" aria-hidden="true" />
                            <span>
                              {sImages.length === 1
                                ? 'صورة واحدة'
                                : `${sImages.length} صور`}
                            </span>
                          </div>
                        )}

                        {cover && (
                          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#E5B338] text-black text-[11px] font-extrabold opacity-0 group-hover:opacity-100 transition-opacity">
                            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>تكبير وتصفح</span>
                          </span>
                        )}
                      </button>

                      {/* Mini Thumbnail Strip for Multi-Page Summaries */}
                      {sImages.length > 1 && (
                        <div className="px-3.5 pt-3 flex items-center gap-1.5 overflow-x-auto">
                          {sImages.slice(0, 5).map((thumb, idx) => (
                            <button
                              key={thumb.id}
                              type="button"
                              onClick={() => handleOpenViewer(summary, idx)}
                              className="relative w-11 h-11 rounded-md overflow-hidden border border-white/[0.1] hover:border-[#E5B338] shrink-0 cursor-pointer"
                              aria-label={`عرض صفحة ${idx + 1}`}
                            >
                              <img
                                src={thumb.dataUrl}
                                alt={`صفحة ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              {idx === 4 && extraCount > 4 && (
                                <span className="absolute inset-0 bg-black/70 text-white text-[10px] font-black font-mono-num flex items-center justify-center">
                                  +{sImages.length - 4}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Details */}
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <h3 className="text-sm sm:text-base font-black text-white leading-snug">
                            {summary.title}
                          </h3>
                          {summary.description && (
                            <p className="mt-1.5 text-xs text-[#8E9BB0] leading-relaxed line-clamp-2">
                              {summary.description}
                            </p>
                          )}
                        </div>

                        <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#8E9BB0]">
                            <span className="truncate">
                              {summary.authorName} ({getRoleLabel(summary.authorRole)})
                            </span>
                            <span className="font-mono-num shrink-0">
                              {formatArabicDate(summary.createdAt.slice(0, 10))}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              {cover && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenViewer(summary, 0)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold text-black bg-[#E5B338] hover:bg-[#F0C454] rounded-md transition-colors cursor-pointer"
                                  >
                                    <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>عرض</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDownloadImage(cover, summary.title, 0)
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#CBD5E1] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] rounded-md transition-colors cursor-pointer"
                                    title="حفظ الصورة"
                                  >
                                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>حفظ</span>
                                  </button>
                                </>
                              )}
                            </div>

                            {/* Edit / Delete strictly hidden from students */}
                            {canManage && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(summary)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-[#E2E8F0] bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] rounded-md transition-colors cursor-pointer"
                                  title="تعديل الملخص"
                                >
                                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>تعديل</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteSummary(summary)}
                                  className="p-1.5 rounded-md text-[#8E9BB0] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors cursor-pointer"
                                  title="حذف الملخص"
                                  aria-label={`حذف ${summary.title}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Create / Edit Modal (Teacher & Assistants Only) */}
      {canManage && (
        <SummaryFormModal
          open={formOpen}
          editingSummary={editingSummary}
          existingImages={
            editingSummary ? imagesBySummary.get(editingSummary.id) || [] : []
          }
          existingChapters={availableChapters}
          onSave={onSaveSummary}
          onCancel={() => {
            setFormOpen(false);
            setEditingSummary(null);
          }}
          onError={onError}
        />
      )}

      {/* Full-Screen Gallery Lightbox (All Users including Students) */}
      {viewerSummary && activeViewerImage && (
        <div
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm flex flex-col justify-between p-3 sm:p-5 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={`معاينة ${viewerSummary.title}`}
          onClick={() => setViewerSummary(null)}
        >
          {/* Top Bar */}
          <div
            className="max-w-6xl w-full mx-auto flex items-center justify-between gap-3 bg-[#111726]/90 border border-white/[0.1] rounded-xl px-4 py-2.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="text-sm font-black text-white truncate">
                {viewerSummary.title}
              </p>
              <p className="text-[11px] text-[#8E9BB0] font-mono-num">
                {viewerSummary.chapter} · صفحة {viewerIndex + 1} من {viewerImages.length}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  handleDownloadImage(
                    activeViewerImage,
                    viewerSummary.title,
                    viewerIndex
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold text-black bg-[#E5B338] hover:bg-[#F0C454] rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>حفظ الصورة</span>
              </button>
              <button
                type="button"
                onClick={() => setViewerSummary(null)}
                className="p-1.5 rounded-lg text-[#8E9BB0] hover:text-white hover:bg-white/[0.1] cursor-pointer"
                aria-label="إغلاق المعاينة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Image Stage */}
          <div
            className="relative flex-1 min-h-0 flex items-center justify-center my-3"
            onClick={(e) => e.stopPropagation()}
          >
            {viewerImages.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setViewerIndex(
                    (i) => (i - 1 + viewerImages.length) % viewerImages.length
                  )
                }
                className="absolute right-1 sm:right-4 z-10 w-10 h-10 rounded-full bg-[#111726]/90 border border-white/[0.15] text-white hover:text-[#E5B338] flex items-center justify-center cursor-pointer"
                aria-label="الصورة السابقة"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}

            <img
              src={activeViewerImage.dataUrl}
              alt={`${viewerSummary.title} - صفحة ${viewerIndex + 1}`}
              className="max-w-[94vw] max-h-[70vh] object-contain rounded-xl border border-white/[0.1] shadow-2xl"
            />

            {viewerImages.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setViewerIndex((i) => (i + 1) % viewerImages.length)
                }
                className="absolute left-1 sm:left-4 z-10 w-10 h-10 rounded-full bg-[#111726]/90 border border-white/[0.15] text-white hover:text-[#E5B338] flex items-center justify-center cursor-pointer"
                aria-label="الصورة التالية"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Thumbnail Strip */}
          {viewerImages.length > 1 && (
            <div
              className="max-w-4xl mx-auto flex items-center justify-center gap-2 overflow-x-auto pb-1 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {viewerImages.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setViewerIndex(idx)}
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-lg overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                    idx === viewerIndex
                      ? 'border-[#E5B338] scale-105'
                      : 'border-white/[0.15] opacity-60 hover:opacity-100'
                  }`}
                  aria-label={`الانتقال إلى صفحة ${idx + 1}`}
                >
                  <img
                    src={img.dataUrl}
                    alt={`مصغر صفحة ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
