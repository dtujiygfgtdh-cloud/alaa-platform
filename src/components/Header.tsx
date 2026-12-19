import { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { TabKey, UserAccount } from '../types';
import { getAccountRoleLabel } from '../utils/storage';

interface HeaderProps {
  currentUser: UserAccount;
  activeTab: TabKey;
  unreadChatCount?: number;
  onSelectTab: (tab: TabKey) => void;
  onLogout: () => void;
}

export function Header({
  currentUser,
  activeTab,
  unreadChatCount = 0,
  onSelectTab,
  onLogout,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAssistant = currentUser.role === 'assistant';
  const canUseChat = isAssistant || currentUser.role === 'teacher';

  const navItems: { key: TabKey; label: string; badge?: number }[] = [
    { key: 'home', label: 'الرئيسية' },
    { key: 'grades', label: 'الدرجات' },
    ...(isAssistant
      ? [{ key: 'daily_grades' as TabKey, label: 'الامتحانات اليومية' }]
      : []),
    { key: 'attendance', label: 'الحضور والغياب' },
    { key: 'announcements', label: 'التبليغات' },
    { key: 'summaries', label: 'الملخصات' },
    ...(canUseChat
      ? [
          {
            key: 'chat' as TabKey,
            label: 'المراسلة',
            badge: unreadChatCount > 0 ? unreadChatCount : undefined,
          },
        ]
      : []),
    ...(isAssistant ? [{ key: 'admin' as TabKey, label: 'الحسابات والإدارة' }] : []),
  ];

  const handleNav = (key: TabKey) => {
    onSelectTab(key);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 px-4 sm:px-6 lg:px-7 pt-3 sm:pt-4">
      <div className="max-w-[1600px] mx-auto bg-[#111726]/95 backdrop-blur-md border border-white/[0.08] rounded-xl px-4 sm:px-5 h-14 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Title with Variation 2 Gold Square Accent */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="inline-flex items-center gap-2.5 text-base sm:text-lg font-black text-white tracking-tight whitespace-nowrap shrink-0 hover:text-[#E5B338] transition-colors cursor-pointer"
        >
          <span
            className="inline-block w-2.5 h-2.5 rounded-[2px] bg-[#E5B338] shadow-[0_0_10px_rgba(229,179,56,0.9)] shrink-0"
            aria-hidden="true"
          />
          <span>منصة الأستاذ علاء طويرش</span>
        </button>

        {/* Zone 2: Clean Nav Links (Desktop) */}
        <nav
          className="hidden md:flex items-center gap-1.5 lg:gap-2"
          aria-label="التنقل الرئيسي"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNav(item.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs lg:text-[13px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                  isActive
                    ? 'text-[#E5B338] bg-[#E5B338]/15 border-[#E5B338]/30'
                    : 'text-[#8E9BB0] border-transparent hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E5B338] text-black text-[10px] font-black font-mono-num flex items-center justify-center shadow-[0_0_8px_rgba(229,179,56,0.5)]">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Exit CTA (+ mobile drawer trigger) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onLogout}
            className="hidden md:inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-extrabold text-black bg-[#E5B338] hover:bg-[#F0C454] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>خروج</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden relative inline-flex items-center justify-center w-9 h-9 rounded-md text-[#8E9BB0] hover:text-white hover:bg-white/[0.06] border border-white/[0.08] transition-colors cursor-pointer"
            aria-label={mobileOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            {!mobileOpen && unreadChatCount > 0 && canUseChat && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E5B338] text-black text-[9px] font-black font-mono-num flex items-center justify-center">
                {unreadChatCount > 9 ? '9+' : unreadChatCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden max-w-[1600px] mx-auto mt-2 bg-[#111726] border border-white/[0.08] rounded-xl px-4 py-4 shadow-2xl animate-fade-in">
          <div className="pb-3 mb-3 border-b border-white/[0.08] text-xs text-[#8E9BB0] flex items-center justify-between gap-2">
            <span className="font-bold text-white truncate">{currentUser.name}</span>
            <span className="shrink-0 text-[#E5B338] font-semibold">
              {getAccountRoleLabel(currentUser)}
              {currentUser.group ? ` · ${currentUser.group}` : ''}
            </span>
          </div>
          <nav className="flex flex-col gap-1" aria-label="قائمة الجوال">
            {navItems.map((item) => {
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleNav(item.key)}
                  className={`flex items-center justify-between text-right px-3 py-2.5 rounded-md text-sm font-semibold transition-colors cursor-pointer border ${
                    isActive
                      ? 'bg-[#E5B338]/15 text-[#E5B338] border-[#E5B338]/30'
                      : 'text-[#8E9BB0] border-transparent hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#E5B338] text-black text-[10px] font-black font-mono-num flex items-center justify-center">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onLogout();
            }}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-extrabold text-black bg-[#E5B338] hover:bg-[#F0C454] rounded-md transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      )}
    </header>
  );
}
