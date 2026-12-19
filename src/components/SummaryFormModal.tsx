import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ImagePlus,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import { StudySummary, SummaryImage } from '../types';
import { compressImageToDataUrl } from '../utils/chatHelpers';
import { generateId } from '../utils/storage';

export const PRESET_CHAPTERS = [
  'الفصل الأول',
  'الفصل الثاني',
  'الفصل الثالث',
  'الفصل الرابع',
  'الفصل الخامس',
  'الفصل السادس',
  'المراجعة المركزة',
  'الأسئلة الوزارية',
];

export interface SummaryFormDraftImage {
  id: string;
  dataUrl: string;
  fileName: string;
  isNew: boolean;
}

interface SummaryFormModalProps {
  open: boolean;
  editingSummary: StudySummary | null;
  existingImages: SummaryImage[];
  existingChapters: string[];
  onSave: (payload: {
    summaryId?: string;
    title: string;
    chapter: string;
    description?: string;
    images: SummaryFormDraftImage[];
  }) => Promise<boolean>;
  onCancel: () => void;
  onError: (text: string) => void;
}

export function SummaryFormModal({
  open,
  editingSummary,
  existingImages,
  existingChapters,
  onSave,
  onCancel,
  onError,
}: SummaryFormModalProps) {
  const [title, setTitle] = useState('');
  const [chapter, setChapter] = useState(PRESET_CHAPTERS[0]);
  const [customChapterMode, setCustomChapterMode] = useState(false);
  const [description, setDescription] = useState('');
  const [draftImages, setDraftImages] = useState<SummaryFormDraftImage[]>([]);
  const [processingCount, setProcessingCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const chapterSuggestions = Array.from(
    new Set([...PRESET_CHAPTERS, ...existingChapters])
  );

  useEffect(() => {
    if (!open) return;
    setFormError('');
    setSaving(false);
    setProcessingCount(0);

    if (editingSummary) {
      setTitle(editingSummary.title);
      setChapter(editingSummary.chapter);
      setCustomChapterMode(!PRESET_CHAPTERS.includes(editingSummary.chapter));
      setDescription(editingSummary.description || '');
      const ordered = [...existingImages]
        .sort((a, b) => a.order - b.order)
        .map((img) => ({
          id: img.id,
          dataUrl: img.dataUrl,
          fileName: img.fileName,
          isNew: false,
        }));
      setDraftImages(ordered);
    } else {
      setTitle('');
      setChapter(PRESET_CHAPTERS[0]);
      setCustomChapterMode(false);
      setDescription('');
      setDraftImages([]);
    }
  }, [open, editingSummary, existingImages]);

  if (!open) return null;

  const handleFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;

    setProcessingCount(files.length);
    const added: SummaryFormDraftImage[] = [];
    const failedNames: string[] = [];

    for (const file of files) {
      try {
        const compressed = await compressImageToDataUrl(file);
        added.push({
          id: generateId('simg'),
          dataUrl: compressed,
          fileName: file.name || 'summary-page.jpg',
          isNew: true,
        });
      } catch {
        failedNames.push(file.name);
      } finally {
        setProcessingCount((c) => Math.max(0, c - 1));
      }
    }

    if (added.length > 0) {
      setDraftImages((prev) => [...prev, ...added]);
      setFormError('');
    }
    if (failedNames.length > 0) {
      onError(`تعذرت معالجة بعض الصور: ${failedNames.join('، ')}`);
    }
  };

  const handleMoveImage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draftImages.length) return;
    setDraftImages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleRemoveImage = (id: string) => {
    setDraftImages((prev) => prev.filter((img) => img.id !== id));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanChapter = chapter.trim();

    if (!cleanTitle) {
      setFormError('يرجى إدخال عنوان الملخص.');
      return;
    }
    if (!cleanChapter) {
      setFormError('يرجى اختيار أو كتابة الفصل / المادة.');
      return;
    }
    if (draftImages.length === 0) {
      setFormError('يرجى إرفاق صورة واحدة على الأقل للملخص.');
      return;
    }

    setFormError('');
    setSaving(true);
    const ok = await onSave({
      summaryId: editingSummary?.id,
      title: cleanTitle,
      chapter: cleanChapter,
      description: description.trim() || undefined,
      images: draftImages,
    });
    setSaving(false);
    if (ok) {
      onCancel();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-modal-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#111726] border border-white/[0.1] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-black/25 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <h2
            id="summary-modal-title"
            className="text-base sm:text-lg font-black text-white flex items-center gap-2"
          >
            <BookOpen className="w-5 h-5 text-[#E5B338]" aria-hidden="true" />
            <span>{editingSummary ? 'تعديل الملخص الدراسي' : 'إضافة ملخص جديد'}</span>
          </h2>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-[#8E9BB0] hover:text-white hover:bg-white/[0.08] cursor-pointer"
            aria-label="إغلاق النافذة"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#FCA5A5] text-xs font-semibold">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label
                htmlFor="summary-title-input"
                className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
              >
                عنوان الملخص
              </label>
              <input
                id="summary-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: ملخص قوانين الفصل الأول مع الأمثلة الوزارية"
                className="w-full px-3.5 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338]"
              />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="summary-chapter-input"
                  className="text-xs font-bold text-[#8E9BB0]"
                >
                  الفصل أو المادة
                </label>
                <button
                  type="button"
                  onClick={() => setCustomChapterMode((v) => !v)}
                  className="text-[11px] font-bold text-[#E5B338] hover:underline cursor-pointer"
                >
                  {customChapterMode ? 'الاختيار من القائمة' : '+ كتابة فصل/مادة مخصصة'}
                </button>
              </div>

              {customChapterMode ? (
                <input
                  id="summary-chapter-input"
                  type="text"
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                  placeholder="مثال: ملحق الرسومات أو الفصل السابع"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338]"
                />
              ) : (
                <select
                  id="summary-chapter-input"
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg focus:outline-none focus:border-[#E5B338] cursor-pointer"
                >
                  {chapterSuggestions.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="summary-desc-input"
                className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
              >
                وصف أو ملاحظة للطلبة (اختياري)
              </label>
              <textarea
                id="summary-desc-input"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="مثال: يتضمن أهم التعاليل والمقارنات المطلوبة للامتحان القادم..."
                className="w-full px-3.5 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338] leading-relaxed"
              />
            </div>
          </div>

          {/* Multi-Image Uploader */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#8E9BB0]">
                صور الملخص ({draftImages.length})
              </span>
              <span className="text-[11px] text-[#4B5A75]">
                يمكنك اختيار صورة واحدة أو عدة صور معاً
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFilesSelected}
              className="hidden"
            />

            <button
              type="button"
              disabled={processingCount > 0}
              onClick={() => fileInputRef.current?.click()}
              className="w-full p-5 rounded-xl border-2 border-dashed border-white/[0.14] hover:border-[#E5B338]/60 bg-[#0B101B] hover:bg-[#151D30]/60 transition-colors flex flex-col items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {processingCount > 0 ? (
                <>
                  <Loader2 className="w-6 h-6 text-[#E5B338] animate-spin" />
                  <span className="text-xs font-bold text-[#E5B338]">
                    جاري تجهيز وضغط ({processingCount}) صورة...
                  </span>
                </>
              ) : (
                <>
                  <div className="w-11 h-11 rounded-xl bg-[#E5B338]/15 border border-[#E5B338]/30 flex items-center justify-center text-[#E5B338]">
                    <ImagePlus className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-extrabold text-white">
                    اضغط لرفع صورة أو عدة صور
                  </span>
                  <span className="text-[11px] text-[#8E9BB0]">
                    JPG أو PNG أو WebP — تُضغط تلقائياً لتحميل سريع للطلبة
                  </span>
                </>
              )}
            </button>

            {/* Draft Images Preview Grid with Reorder & Delete */}
            {draftImages.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {draftImages.map((img, idx) => (
                  <div
                    key={img.id}
                    className="group relative rounded-xl overflow-hidden border border-white/[0.1] bg-[#0B101B]"
                  >
                    <img
                      src={img.dataUrl}
                      alt={`صفحة ${idx + 1}`}
                      className="w-full h-28 object-cover"
                    />
                    <div className="px-2 py-1.5 bg-[#0C121E] border-t border-white/[0.06] flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold font-mono-num text-[#E5B338]">
                        صفحة {idx + 1}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveImage(idx, -1)}
                          className="p-1 rounded text-[#8E9BB0] hover:text-white disabled:opacity-25 cursor-pointer"
                          title="تقديم الصورة"
                          aria-label="تقديم الصورة"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draftImages.length - 1}
                          onClick={() => handleMoveImage(idx, 1)}
                          className="p-1 rounded text-[#8E9BB0] hover:text-white disabled:opacity-25 cursor-pointer"
                          title="تأخير الصورة"
                          aria-label="تأخير الصورة"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(img.id)}
                          className="p-1 rounded text-[#8E9BB0] hover:text-[#EF4444] cursor-pointer"
                          title="إزالة الصورة"
                          aria-label="إزالة الصورة"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-white/[0.08] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs sm:text-sm font-bold text-[#CBD5E1] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] rounded-lg transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving || processingCount > 0}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingSummary ? 'حفظ التعديلات' : 'نشر الملخص'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
