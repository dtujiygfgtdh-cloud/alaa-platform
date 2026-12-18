import { useEffect } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  text: string;
  tone: ToastTone;
}

interface ToastProps {
  toast: ToastMessage | null;
  onClose: () => void;
}

export function Toast({ toast, onClose }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onClose, 3800);
    return () => window.clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  const toneStyles: Record<
    ToastTone,
    { container: string; icon: typeof CheckCircle2; iconColor: string }
  > = {
    success: {
      container: 'bg-[#151D30] text-white border-[#E5B338]/40',
      icon: CheckCircle2,
      iconColor: 'text-[#E5B338]',
    },
    error: {
      container: 'bg-[#1F1215] text-red-100 border-red-500/40',
      icon: AlertTriangle,
      iconColor: 'text-[#EF4444]',
    },
    info: {
      container: 'bg-[#111726] text-[#F1F5F9] border-white/[0.14]',
      icon: Info,
      iconColor: 'text-[#60A5FA]',
    },
  };

  const { container, icon: Icon, iconColor } = toneStyles[toast.tone];

  return (
    <div
      className="fixed bottom-5 left-5 right-5 sm:right-auto sm:left-6 sm:max-w-sm z-50 animate-fade-in"
      role="status"
      aria-live="polite"
    >
      <div
        className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border shadow-2xl ${container}`}
      >
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} aria-hidden="true" />
          <span>{toast.text}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[#8E9BB0] hover:text-white transition-colors p-1 rounded cursor-pointer"
          aria-label="إغلاق التنبيه"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
