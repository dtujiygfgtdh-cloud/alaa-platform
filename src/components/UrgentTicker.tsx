import { Megaphone, Pencil } from 'lucide-react';

interface UrgentTickerProps {
  text: string;
  canEdit: boolean;
  onEditClick: () => void;
}

export function UrgentTicker({ text, canEdit, onEditClick }: UrgentTickerProps) {
  return (
    <div className="w-full bg-[#111726] text-[#F1F5F9] border border-white/[0.08] rounded-xl overflow-hidden flex items-stretch">
      <div className="bg-[#E5B338] text-black px-3 sm:px-4 py-2 flex items-center gap-2 font-black text-xs shrink-0 whitespace-nowrap">
        <Megaphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>تنبيه عاجل</span>
      </div>

      <div className="ticker-container flex-1 overflow-hidden flex items-center px-4 py-2 min-w-0">
        <div className="animate-ticker-rtl text-xs sm:text-sm font-medium text-[#F1F5F9]">
          {text || 'لا توجد تنبيهات عاجلة في الوقت الحالي.'}
        </div>
      </div>

      {canEdit && (
        <button
          type="button"
          onClick={onEditClick}
          className="px-3 sm:px-4 py-2 bg-[#192338] hover:bg-[#1C263D] text-[#E5B338] border-r border-white/[0.08] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">تعديل</span>
        </button>
      )}
    </div>
  );
}
