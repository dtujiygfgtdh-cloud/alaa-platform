import { FormEvent, useMemo, useState } from 'react';
import { Bell, Send, Trash2 } from 'lucide-react';
import {
  Announcement,
  AnnouncementCategory,
  PlatformState,
  UserAccount,
} from '../types';
import {
  formatArabicDate,
  getCategoryLabel,
  getRoleLabel,
  getUniqueGroups,
} from '../utils/storage';

interface AnnouncementsViewProps {
  currentUser: UserAccount;
  state: PlatformState;
  onAddAnnouncement: (payload: {
    title: string;
    body: string;
    category: AnnouncementCategory;
    targetGroup: string;
  }) => void;
  onDeleteAnnouncement: (ann: Announcement) => void;
}

export function AnnouncementsView({
  currentUser,
  state,
  onAddAnnouncement,
  onDeleteAnnouncement,
}: AnnouncementsViewProps) {
  const canSend =
    currentUser.role === 'teacher' || currentUser.role === 'assistant';
  const isAssistant = currentUser.role === 'assistant';
  const groups = useMemo(
    () => getUniqueGroups(state.accounts, state.groups),
    [state.accounts, state.groups]
  );

  const [selectedCategory, setSelectedCategory] = useState<
    'all' | AnnouncementCategory
  >('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('urgent');
  const [targetGroup, setTargetGroup] = useState('الكل');
  const [formError, setFormError] = useState('');

  const visibleAnnouncements = useMemo(() => {
    return [...state.announcements]
      .filter((ann) => {
        if (
          !canSend &&
          ann.targetGroup !== 'الكل' &&
          ann.targetGroup !== currentUser.group
        ) {
          return false;
        }
        if (selectedCategory !== 'all' && ann.category !== selectedCategory) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [state.announcements, canSend, currentUser.group, selectedCategory]);

  const categories: { key: 'all' | AnnouncementCategory; label: string }[] = [
    { key: 'all', label: 'جميع التبليغات' },
    { key: 'urgent', label: 'عاجل ومهم' },
    { key: 'exam', label: 'امتحانات' },
    { key: 'schedule', label: 'جداول' },
    { key: 'general', label: 'عام' },
  ];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      setFormError('يرجى إدخال عنوان التبليغ ونص الإشعار.');
      return;
    }
    onAddAnnouncement({
      title: title.trim(),
      body: body.trim(),
      category,
      targetGroup,
    });
    setTitle('');
    setBody('');
    setCategory('urgent');
    setTargetGroup('الكل');
    setFormError('');
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div className="pb-3 border-b border-white/[0.08]">
        <h1 className="text-xl sm:text-2xl font-black text-white">
          التبليغات والإشعارات
        </h1>
        <p className="text-xs sm:text-sm text-[#8E9BB0] mt-1">
          {canSend
            ? 'إرسال التبليغات والإشعارات لجميع الطلبة أو لمجموعة محددة. التبليغات بتصنيف "عاجل ومهم" تظهر تلقائياً في شريط التبليغات المهمة داخل الصفحة الرئيسية.'
            : 'مركز الرسائل الرسمية والتنبيهات المرسلة من الأستاذ وإدارة المنصة.'}
        </p>
      </div>

      {/* Inline Announcement Composer for Teacher & Assistants */}
      {canSend && (
        <section className="bg-[#111726] border border-white/[0.08] rounded-xl p-5">
          <h2 className="text-base font-extrabold text-white flex items-center gap-2 mb-4 pb-3 border-b border-white/[0.08]">
            <Send className="w-4 h-4 text-[#E5B338]" aria-hidden="true" />
            <span>إرسال تبليغ أو إشعار جديد للطلبة</span>
          </h2>

          {formError && (
            <div className="mb-4 p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#FCA5A5] text-xs font-semibold">
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-6">
                <label
                  htmlFor="inline-ann-title"
                  className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
                >
                  عنوان التبليغ
                </label>
                <input
                  id="inline-ann-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: موعد المراجعة الشاملة للامتحان الوزاري"
                  className="w-full px-3.5 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg focus:outline-none focus:border-[#E5B338]"
                />
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="inline-ann-category"
                  className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
                >
                  التصنيف
                </label>
                <select
                  id="inline-ann-category"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as AnnouncementCategory)
                  }
                  className="w-full px-3 py-2 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-lg focus:outline-none focus:border-[#E5B338] cursor-pointer"
                >
                  <option value="urgent">عاجل ومهم (يظهر بالرئيسية)</option>
                  <option value="exam">امتحانات</option>
                  <option value="schedule">جداول</option>
                  <option value="general">عام</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="inline-ann-group"
                  className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
                >
                  إرسال إلى
                </label>
                <select
                  id="inline-ann-group"
                  value={targetGroup}
                  onChange={(e) => setTargetGroup(e.target.value)}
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
              <label
                htmlFor="inline-ann-body"
                className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
              >
                نص الرسالة / الإشعار
              </label>
              <textarea
                id="inline-ann-body"
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="اكتب التبليغ بوضوح لإرساله إلى الطلبة..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] text-white placeholder:text-[#4B5A75] rounded-lg leading-relaxed focus:outline-none focus:border-[#E5B338]"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:brightness-105 rounded-lg transition-all cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>
                  {targetGroup === 'الكل'
                    ? 'إرسال الإشعار لجميع الطلبة'
                    : `إرسال إلى ${targetGroup}`}
                </span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Category Filter */}
      <div
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111726] border border-white/[0.08] rounded-lg"
        role="tablist"
        aria-label="تصنيف التبليغات"
      >
        {categories.map((cat) => {
          const active = selectedCategory === cat.key;
          return (
            <button
              key={cat.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedCategory(cat.key)}
              className={`px-3.5 py-1.5 text-xs sm:text-sm font-bold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1C263D] text-[#E5B338]'
                  : 'text-[#8E9BB0] hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Editorial Feed */}
      <section className="bg-[#111726] border border-white/[0.08] rounded-xl divide-y divide-white/[0.06] overflow-hidden">
        {visibleAnnouncements.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <Bell className="w-8 h-8 text-[#3B4861] mx-auto mb-3" aria-hidden="true" />
            <p className="text-base font-bold text-white">
              لا توجد تبليغات ضمن هذا التصنيف
            </p>
            <p className="text-sm text-[#8E9BB0] mt-1">
              جرّب اختيار تصنيف آخر لعرض جميع الرسائل الصادرة.
            </p>
          </div>
        ) : (
          visibleAnnouncements.map((ann) => {
            const meta = getCategoryLabel(ann.category);
            const canDelete =
              isAssistant || ann.authorName === currentUser.name;
            return (
              <article
                key={ann.id}
                className={`p-5 sm:p-6 transition-colors ${
                  ann.category === 'urgent'
                    ? 'bg-[#E5B338]/[0.05] hover:bg-[#E5B338]/[0.08]'
                    : 'hover:bg-[#151D30]/70'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center flex-wrap gap-2 text-xs text-[#8E9BB0] mb-2">
                      <span className={`font-extrabold ${meta.colorClass}`}>
                        {ann.category === 'urgent' ? 'عاجل ومهم' : meta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {formatArabicDate(ann.createdAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {ann.authorName} ({getRoleLabel(ann.authorRole)})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        الفئة: {ann.targetGroup === 'الكل' ? 'جميع الطلبة' : ann.targetGroup}
                      </span>
                    </div>

                    <h2 className="text-base sm:text-lg font-extrabold text-white leading-snug">
                      {ann.title}
                    </h2>
                    <p className="mt-2 text-sm text-[#CBD5E1] leading-relaxed max-w-4xl">
                      {ann.body}
                    </p>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteAnnouncement(ann)}
                      className="p-2 rounded-lg text-[#8E9BB0] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors shrink-0 cursor-pointer"
                      title="حذف التبليغ"
                      aria-label={`حذف التبليغ ${ann.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
