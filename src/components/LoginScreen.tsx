import { FormEvent, useState } from 'react';
import { Eye, EyeOff, Lock, AlertCircle } from 'lucide-react';
import { UserAccount } from '../types';

const LOGIN_HERO_IMAGE = '/src/assets/images/login_academic_hero_1797625817985.jpg';

interface LoginScreenProps {
  accounts: UserAccount[];
  academicYear: string;
  onLoginSuccess: (account: UserAccount) => void;
}

export function LoginScreen({
  accounts,
  academicYear,
  onLoginSuccess,
}: LoginScreenProps) {
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<{ title: string; detail: string; isLocked?: boolean } | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const attemptLogin = (rawCode: string, rawPassword: string) => {
    const cleanCode = rawCode.trim().toUpperCase();
    const cleanPassword = rawPassword.trim();

    if (!cleanCode || !cleanPassword) {
      setError({
        title: 'بيانات غير مكتملة',
        detail: 'يرجى إدخال الكود التعريفي وكلمة المرور للمتابعة.',
      });
      return;
    }

    const found = accounts.find(
      (acc) => acc.code.toUpperCase() === cleanCode
    );

    if (!found || found.password !== cleanPassword) {
      setError({
        title: 'تعذّر تسجيل الدخول',
        detail: 'الكود التعريفي أو كلمة المرور غير صحيحة. يرجى التحقق وإعادة المحاولة.',
      });
      return;
    }

    if (found.role === 'student' && found.isLocked) {
      setError({
        title: 'الحساب مقفل حالياً',
        detail:
          'تم تسجيل الدخول بهذا الكود مسبقاً من جهاز آخر تطبيقاً لنظام الدخول لمرة واحدة. يرجى التواصل مع الأستاذ علاء طويرش أو أحد المساعدين لفك قفل الحساب.',
        isLocked: true,
      });
      return;
    }

    setError(null);
    onLoginSuccess(found);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    attemptLogin(code, password);
  };

  return (
    <div className="min-h-screen w-full bg-[#090D14] text-[#F1F5F9] flex flex-col lg:grid lg:grid-cols-12 items-stretch">
      {/* Right Column in RTL: Dark Obsidian Login Form */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-14 bg-[#111726] border-b lg:border-b-0 lg:border-l border-white/[0.08]">
        <div className="w-full max-w-md mx-auto">
          {/* Brand lockup */}
          <div className="flex items-center gap-3 mb-8">
            <span
              className="inline-block w-3 h-3 rounded-[2px] bg-[#E5B338] shadow-[0_0_14px_rgba(229,179,56,0.9)] shrink-0"
              aria-hidden="true"
            />
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                منصة الأستاذ علاء طويرش
              </h1>
              <p className="text-xs text-[#8E9BB0] mt-0.5 font-mono-num">
                البوابة التعليمية الموحدة · {academicYear}
              </p>
            </div>
          </div>

          <div className="mb-7">
            <h2 className="text-2xl font-extrabold text-white">
              تسجيل الدخول
            </h2>
            <p className="text-sm text-[#8E9BB0] mt-1.5 leading-relaxed">
              أدخل الكود التعريفي وكلمة المرور للوصول إلى حساب الطالب أو الإدارة.
            </p>
          </div>

          {error && (
            <div
              className={`mb-6 p-4 rounded-lg border text-sm leading-relaxed animate-fade-in ${
                error.isLocked
                  ? 'bg-[#E5B338]/10 border-[#E5B338]/30 text-[#F8E7B2]'
                  : 'bg-red-500/10 border-red-500/25 text-red-200'
              }`}
              role="alert"
            >
              <div className="flex items-start gap-2.5">
                {error.isLocked ? (
                  <Lock className="w-4 h-4 mt-1 shrink-0 text-[#E5B338]" aria-hidden="true" />
                ) : (
                  <AlertCircle className="w-4 h-4 mt-1 shrink-0 text-[#EF4444]" aria-hidden="true" />
                )}
                <div>
                  <p className="font-bold text-white">{error.title}</p>
                  <p className="mt-1 opacity-90">{error.detail}</p>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-code"
                className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
              >
                الكود التعريفي
              </label>
              <input
                id="login-code"
                type="text"
                dir="ltr"
                autoComplete="username"
                placeholder="أدخل الكود التعريفي"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-4 py-3 text-right sm:text-left bg-[#0B101B] border border-white/[0.08] rounded-lg text-white placeholder:text-[#4B5A75] font-mono-num focus:outline-none focus:border-[#E5B338] transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-bold text-[#8E9BB0] mb-1.5"
              >
                كلمة المرور
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-3 pl-11 text-right sm:text-left bg-[#0B101B] border border-white/[0.08] rounded-lg text-white placeholder:text-[#4B5A75] font-mono-num focus:outline-none focus:border-[#E5B338] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 left-0 px-3 flex items-center text-[#8E9BB0] hover:text-[#E5B338] transition-colors cursor-pointer"
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 px-5 mt-2 bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:from-[#F0C454] hover:to-[#D6A329] text-black font-black text-sm rounded-lg transition-all cursor-pointer"
            >
              دخول إلى المنصة
            </button>
          </form>
        </div>
      </div>

      {/* Left Column in RTL: Architectural Academic Panel */}
      <div className="lg:col-span-6 xl:col-span-7 relative min-h-[300px] lg:min-h-screen bg-[#090D14] overflow-hidden flex flex-col justify-end">
        {!imgFailed ? (
          <img
            src={LOGIN_HERO_IMAGE}
            alt="قاعة أكاديمية حديثة بأقواس زرقاء داكنة وإضاءة ذهبية"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#090D14] via-[#111726] to-[#151D30]" />
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-[#090D14] via-[#090D14]/70 to-[#090D14]/40" />

        <div className="relative z-10 p-8 sm:p-12 lg:p-16 max-w-2xl">
          <p className="text-xs font-bold text-[#E5B338] mb-3 tracking-wide">
            التميز الأكاديمي يبدأ بالمتابعة الدقيقة
          </p>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white leading-snug text-balance">
            منظومة واحدة تجمع الطالب وولي الأمر والإدارة في مسار واضح نحو التفوق الوزاري.
          </h2>

          <div className="mt-8 pt-6 border-t border-white/[0.12] grid grid-cols-1 sm:grid-cols-3 gap-6 text-white">
            <div>
              <p className="text-sm font-extrabold text-[#E5B338]">حماية الجلسة الواحدة</p>
              <p className="text-xs text-[#8E9BB0] mt-1 leading-relaxed">
                يُقفل كود الطالب تلقائياً عند الدخول الأول لمنع مشاركة الحساب.
              </p>
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#E5B338]">درجات وحضور لحظي</p>
              <p className="text-xs text-[#8E9BB0] mt-1 leading-relaxed">
                متابعة فورية لنتائج الامتحانات وسجل الالتزام وتواصل مباشر مع ولي الأمر.
              </p>
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#E5B338]">تحكم مرن للصلاحيات</p>
              <p className="text-xs text-[#8E9BB0] mt-1 leading-relaxed">
                الأستاذ يتابع جميع الدرجات ويرسل التبليغات، والإدارة تتحكم بالحسابات والمجموعات.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
