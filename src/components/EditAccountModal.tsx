import { FormEvent, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Role, UserAccount } from '../types';
import { ASSISTANT_DEFAULT_PASSWORD } from '../data/seedData';
import { isOwnerAssistant } from '../utils/storage';

interface EditAccountModalProps {
  account: UserAccount | null;
  groups: string[];
  existingCodes: string[];
  onSave: (updated: UserAccount) => void;
  onCancel: () => void;
}

export function EditAccountModal({
  account,
  groups,
  existingCodes,
  onSave,
  onCancel,
}: EditAccountModalProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('student');
  const [group, setGroup] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!account) return;
    setName(account.name);
    setCode(account.code);
    setPassword(account.password);
    setRole(account.role);
    setGroup(account.group || groups[0] || '');
    setParentPhone(account.parentPhone || '');
    setIsLocked(account.isLocked);
    setError('');
  }, [account, groups]);

  if (!account) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const editingOwner = isOwnerAssistant(account);
    const cleanCode = editingOwner ? code.trim() : code.trim().toUpperCase();
    const isRegularAssistant = role === 'assistant' && !editingOwner;
    const finalPassword = isRegularAssistant
      ? ASSISTANT_DEFAULT_PASSWORD
      : password.trim();
    if (!name.trim() || !cleanCode || !finalPassword) {
      setError('يرجى إدخال الاسم والكود التعريفي وكلمة المرور.');
      return;
    }

    const codeTaken = existingCodes.some(
      (c) =>
        c.toUpperCase() === cleanCode.toUpperCase() &&
        cleanCode.toUpperCase() !== account.code.toUpperCase()
    );
    if (codeTaken) {
      setError('هذا الكود التعريفي مستخدم لحساب آخر بالفعل.');
      return;
    }

    const effectiveRole: Role = editingOwner ? 'assistant' : role;
    const effectivePassword =
      effectiveRole === 'assistant' && !editingOwner
        ? ASSISTANT_DEFAULT_PASSWORD
        : finalPassword;

    onSave({
      ...account,
      name: name.trim(),
      code: cleanCode,
      password: effectivePassword,
      role: effectiveRole,
      isOwner: editingOwner ? true : account.isOwner,
      group: effectiveRole === 'student' ? group.trim() : undefined,
      parentPhone: effectiveRole === 'student' ? parentPhone.trim() : undefined,
      isLocked: effectiveRole === 'student' ? isLocked : false,
    });
  };

  const editingOwner = isOwnerAssistant(account);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-account-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-lg bg-[#111726] rounded-xl border border-white/[0.12] shadow-2xl p-6 animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <h3 id="edit-account-title" className="text-base font-extrabold text-white">
              تعديل بيانات الحساب
            </h3>
            <p className="text-xs text-[#E5B338] mt-0.5 font-mono-num">{account.code}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 text-[#8E9BB0] hover:text-white rounded transition-colors cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/25 text-red-200 text-xs font-semibold">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
              الاسم الكامل
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-md focus:outline-none focus:border-[#E5B338]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                الكود التعريفي
              </label>
              <input
                type="text"
                dir="ltr"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3 py-2.5 text-sm text-right sm:text-left bg-[#0B101B] border border-white/[0.08] text-white font-mono-num rounded-md focus:outline-none focus:border-[#E5B338]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                كلمة المرور
              </label>
              <input
                type="text"
                dir="ltr"
                value={
                  role === 'assistant' && !editingOwner
                    ? ASSISTANT_DEFAULT_PASSWORD
                    : password
                }
                readOnly={role === 'assistant' && !editingOwner}
                onChange={(e) => setPassword(e.target.value)}
                className={`w-full px-3 py-2.5 text-sm text-right sm:text-left border border-white/[0.08] font-mono-num rounded-md focus:outline-none focus:border-[#E5B338] ${
                  role === 'assistant' && !editingOwner
                    ? 'bg-[#090D14] text-[#8E9BB0] cursor-not-allowed'
                    : 'bg-[#0B101B] text-white'
                }`}
              />
              {role === 'assistant' && !editingOwner && (
                <p className="mt-1 text-[11px] text-[#8E9BB0]">
                  كلمة مرور موحدة لجميع المساعدين
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                نوع الحساب
              </label>
              <select
                value={editingOwner ? 'assistant' : role}
                disabled={editingOwner}
                onChange={(e) => {
                  const nextRole = e.target.value as Role;
                  setRole(nextRole);
                  if (nextRole === 'assistant') {
                    setPassword(ASSISTANT_DEFAULT_PASSWORD);
                  } else if (password === ASSISTANT_DEFAULT_PASSWORD) {
                    setPassword('123456');
                  }
                }}
                className={`w-full px-3 py-2.5 text-sm border border-white/[0.08] rounded-md focus:outline-none focus:border-[#E5B338] ${
                  editingOwner
                    ? 'bg-[#090D14] text-[#8E9BB0] cursor-not-allowed'
                    : 'bg-[#0B101B] text-white cursor-pointer'
                }`}
              >
                <option value="student">طالب</option>
                <option value="assistant">مساعد (كلمة مرور موحدة)</option>
                <option value="teacher">الأستاذ (مشاهدة وتبليغات)</option>
              </select>
              {editingOwner && (
                <p className="mt-1 text-[11px] text-[#E5B338] font-semibold">
                  حساب المساعد المالك — صلاحيات كاملة محمية
                </p>
              )}
            </div>

            {role === 'student' && (
              <div>
                <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                  المجموعة
                </label>
                <select
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-[#0B101B] border border-white/[0.08] text-white rounded-md focus:outline-none focus:border-[#E5B338] cursor-pointer"
                >
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {role === 'student' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-bold text-[#8E9BB0] mb-1.5">
                  هاتف ولي الأمر
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm text-right sm:text-left bg-[#0B101B] border border-white/[0.08] text-white font-mono-num rounded-md focus:outline-none focus:border-[#E5B338]"
                />
              </div>

              <label className="flex items-center gap-2.5 pt-5 text-sm font-semibold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={isLocked}
                  onChange={(e) => setIsLocked(e.target.checked)}
                  className="w-4 h-4 accent-[#E5B338] rounded"
                />
                <span>قفل الحساب (يمنع الدخول)</span>
              </label>
            </div>
          )}

          <div className="pt-3 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-bold text-[#F1F5F9] bg-[#192338] hover:bg-[#1C263D] border border-white/[0.08] rounded-md transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-extrabold text-black bg-gradient-to-br from-[#E5B338] to-[#C49420] hover:from-[#F0C454] hover:to-[#D6A329] rounded-md transition-colors cursor-pointer"
            >
              حفظ التغييرات
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
