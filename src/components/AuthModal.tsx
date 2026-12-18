import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { SUDAN_STATES } from '../config/admin';
import { useFirebase } from '../contexts/FirebaseContext';

interface AuthErrorDisplay {
  code: string | null;
  explanation: string;
}

function parseFirebaseAuthError(err: unknown): AuthErrorDisplay {
  const rawCode = (err as { code?: string })?.code;
  const rawMsg = err instanceof Error ? err.message : String(err ?? '');
  const extractedMatch = rawMsg.match(/auth\/[a-z0-9-]+/i);
  const code = rawCode || (extractedMatch ? extractedMatch[0].toLowerCase() : null);

  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        code,
        explanation:
          'تسجيل الدخول بالبريد وكلمة المرور غير مفعّل حالياً في إعدادات Authentication داخل مشروع Firebase.',
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return {
        code,
        explanation: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
      };
    case 'auth/user-not-found':
      return {
        code,
        explanation: 'لا يوجد حساب مسجل بهذا البريد الإلكتروني.',
      };
    case 'auth/email-already-in-use':
      return {
        code,
        explanation: 'هذا البريد مسجل مسبقاً؛ استخدم تبويب تسجيل الدخول.',
      };
    case 'auth/weak-password':
      return {
        code,
        explanation: 'كلمة المرور يجب أن تتكون من 6 أحرف أو أرقام على الأقل.',
      };
    case 'auth/invalid-email':
      return {
        code,
        explanation: 'صيغة البريد الإلكتروني غير صحيحة.',
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        explanation: 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.',
      };
    case 'auth/popup-blocked':
      return {
        code,
        explanation: 'حظر المتصفح النافذة المنبثقة — يرجى السماح بالنوافذ المنبثقة لهذا الموقع.',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        explanation: 'نطاق هذا الموقع غير مضاف في Authorized domains بإعدادات Firebase Authentication.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        explanation: 'تعذر الاتصال بالشبكة أو بخدمة المصادقة.',
      };
    case 'auth/too-many-requests':
      return {
        code,
        explanation: 'تم إرسال محاولات كثيرة متتالية؛ انتظر قليلاً ثم أعد المحاولة.',
      };
    default:
      return {
        code,
        explanation: rawMsg || 'تعذر إتمام المصادقة. حاول مرة أخرى.',
      };
  }
}

export const AuthModal: React.FC<{
  defaultStudentName?: string;
  currentOverallScore?: number;
  onSyncStudentName?: (name: string) => void;
}> = ({ defaultStudentName = '', currentOverallScore = 0, onSyncStudentName }) => {
  const {
    user,
    userProfile,
    needsProfileSetup,
    authModalOpen,
    authModalMode,
    closeAuthModal,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendResetPassword,
    resendVerificationEmail,
    saveUserProfile,
    signOutUser,
  } = useFirebase();

  const [mode, setMode] = useState<'login' | 'register'>(authModalMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(defaultStudentName);
  const [stateName, setStateName] = useState(SUDAN_STATES[0]);
  const [organization, setOrganization] = useState('');
  const [contact, setContact] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorState, setErrorState] = useState<AuthErrorDisplay | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Clear previous feedback & sync initial tab whenever modal opens/closes or auth user changes
  useEffect(() => {
    setErrorState(null);
    setInfoMsg(null);
    if (authModalOpen) {
      setMode(authModalMode);
    }
  }, [authModalOpen, authModalMode, user]);

  // Sync form fields when userProfile or Google displayName arrives
  useEffect(() => {
    if (userProfile) {
      setFullName(userProfile.fullName ?? '');
      setStateName(userProfile.state || SUDAN_STATES[0]);
      setOrganization(userProfile.organization ?? '');
      setContact(userProfile.contact ?? '');
    } else if (user) {
      setFullName((prev) => prev || user.displayName || defaultStudentName || '');
      setContact((prev) => prev || user.email || '');
    }
  }, [user, userProfile, defaultStudentName]);

  const isVisible = authModalOpen || needsProfileSetup;
  if (!isVisible) return null;

  const handleGoogleLogin = async () => {
    setBusy(true);
    setErrorState(null);
    setInfoMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorState(parseFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorState(null);
    setInfoMsg(null);

    if (!email.trim() || !password) {
      setErrorState({ code: null, explanation: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' });
      return;
    }

    if (mode === 'register') {
      const effectiveContact = contact.trim() || email.trim();
      if (fullName.trim().length < 2 || organization.trim().length < 2 || effectiveContact.length < 3) {
        setErrorState({
          code: null,
          explanation: 'يرجى إدخال الاسم الكامل (حرفان+)، والجهة/المهنة (حرفان+)، ووسيلة التواصل (3 أحرف+).',
        });
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await registerWithEmail(email, password, {
          fullName: fullName.trim(),
          state: stateName,
          organization: organization.trim(),
          contact: contact.trim() || email.trim(),
        });
        onSyncStudentName?.(fullName.trim());
      }
    } catch (err) {
      setErrorState(parseFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      setErrorState({
        code: null,
        explanation: 'اكتب بريدك الإلكتروني أولاً لإرسال رابط استعادة كلمة المرور.',
      });
      return;
    }
    setBusy(true);
    setErrorState(null);
    setInfoMsg(null);
    try {
      await sendResetPassword(email);
      setInfoMsg('تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.');
    } catch (err) {
      setErrorState(parseFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorState(null);
    setInfoMsg(null);

    if (fullName.trim().length < 2 || organization.trim().length < 2 || contact.trim().length < 3) {
      setErrorState({
        code: null,
        explanation: 'يرجى إكمال الاسم الكامل، الولاية، الجهة/المهنة، ووسيلة التواصل.',
      });
      return;
    }

    setBusy(true);
    try {
      const saved = await saveUserProfile(
        {
          fullName: fullName.trim(),
          state: stateName,
          organization: organization.trim(),
          contact: contact.trim(),
        },
        currentOverallScore
      );
      onSyncStudentName?.(saved.fullName);
      setInfoMsg('تم حفظ بياناتك بنجاح في الخادم.');
      if (authModalOpen) {
        window.setTimeout(() => closeAuthModal(), 700);
      }
    } catch (err) {
      setErrorState(parseFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="تسجيل الدخول وبيانات المتدرب"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#131C29] p-5 sm:p-6 text-slate-100 shadow-2xl space-y-4 my-auto">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-white">
              {!user
                ? 'حساب المتدرب على المنصة'
                : needsProfileSetup
                ? 'إكمال بيانات التسجيل'
                : 'الملف الشخصي المحفوظ'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {!user
                ? 'سجّل الدخول لحفظ تقدمك وإصدار شهادتك الرسمية الموثقة برقم فريد.'
                : needsProfileSetup
                ? 'أكمل بياناتك لمرة واحدة فقط لربط شهادتك بالهيئة السودانية لتمكين الشباب.'
                : 'بياناتك وتقدمك محفوظة ومزامنة بأمان على الخادم.'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="إغلاق النافذة"
            className="rounded-lg border border-slate-700 bg-[#0B111A] p-1.5 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {errorState && (
          <div className="rounded-lg border border-amber-500/70 bg-[#0B111A] px-3.5 py-2.5 text-xs text-slate-100 space-y-1 leading-relaxed">
            {errorState.code && (
              <div className="font-mono-tech text-[11px] font-bold text-amber-300" dir="ltr">
                {errorState.code}
              </div>
            )}
            <div className="text-slate-200">{errorState.explanation}</div>
          </div>
        )}

        {infoMsg && (
          <div className="rounded-lg border border-emerald-600/70 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-100 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{infoMsg}</span>
          </div>
        )}

        {/* SIGNED OUT VIEW: Google + Email/Password */}
        {!user ? (
          <div className="space-y-4">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-600 bg-white px-4 py-2.5 text-sm font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4 text-[#007229]" />
              <span>المتابعة بحساب Google</span>
            </button>

            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <div className="h-px flex-1 bg-slate-800" />
              <span>أو بالبريد الإلكتروني وكلمة المرور</span>
              <div className="h-px flex-1 bg-slate-800" />
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#0B111A] p-1 border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorState(null);
                  setInfoMsg(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 font-semibold cursor-pointer ${
                  mode === 'login' ? 'bg-[#007229] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>تسجيل الدخول</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorState(null);
                  setInfoMsg(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 font-semibold cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[#007229] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>حساب جديد</span>
              </button>
            </div>

            <form onSubmit={handleEmailAuth} className="space-y-3 text-xs">
              {mode === 'register' && (
                <>
                  <label className="block space-y-1">
                    <span className="text-slate-300">الاسم الكامل *</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="الاسم الثلاثي كما سيظهر في الشهادة"
                      className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-3 py-2 text-white focus:border-[#008B3D] focus:outline-none"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-slate-300">الولاية *</span>
                      <select
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-2.5 py-2 text-white focus:border-[#008B3D] focus:outline-none"
                      >
                        {SUDAN_STATES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-slate-300">الجهة / المهنة *</span>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={100}
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                        placeholder="طالب / مهندس / ..."
                        className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-3 py-2 text-white focus:border-[#008B3D] focus:outline-none"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-slate-300">رقم الهاتف أو وسيلة التواصل *</span>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={120}
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder="مثال: 0912345678 أو البريد"
                      className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-3 py-2 text-white focus:border-[#008B3D] focus:outline-none"
                    />
                  </label>
                </>
              )}

              <label className="block space-y-1">
                <span className="text-slate-300">البريد الإلكتروني *</span>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-3 py-2 text-left text-white focus:border-[#008B3D] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-slate-300">كلمة المرور *</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-3 py-2 text-left text-white focus:border-[#008B3D] focus:outline-none"
                />
              </label>

              {mode === 'login' && (
                <div className="text-left">
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="text-[11px] text-sky-400 hover:underline cursor-pointer"
                  >
                    نسيت كلمة المرور؟
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-[#007229] py-2.5 text-sm font-bold text-white hover:bg-[#008b3d] disabled:opacity-60 cursor-pointer"
              >
                {busy
                  ? 'جاري التنفيذ...'
                  : mode === 'login'
                  ? 'تسجيل الدخول'
                  : 'إنشاء الحساب وحفظ البيانات'}
              </button>
            </form>
          </div>
        ) : (
          /* SIGNED IN VIEW: Complete or Edit Registration Form */
          <form onSubmit={handleSaveProfile} className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B111A] px-3 py-2">
              <div className="flex items-center gap-2 truncate">
                <Mail className="h-4 w-4 text-emerald-400 shrink-0" />
                <span className="truncate font-mono-tech text-slate-200">{user.email}</span>
              </div>
              {user.emailVerified ? (
                <span className="text-[10px] font-bold text-emerald-400 shrink-0">موثّق ✓</span>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await resendVerificationEmail().catch(() => {});
                    setInfoMsg('تم إرسال رسالة تأكيد البريد الإلكتروني.');
                  }}
                  className="text-[10px] text-amber-300 underline shrink-0 cursor-pointer"
                >
                  تأكيد البريد
                </button>
              )}
            </div>

            <label className="block space-y-1">
              <span className="text-slate-300">الاسم الكامل (يظهر في الشهادة) *</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="اكتب اسمك الكامل بالعربية..."
                className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-3 py-2 text-white focus:border-[#008B3D] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-slate-300">الولاية *</span>
                <select
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-2.5 py-2 text-white focus:border-[#008B3D] focus:outline-none"
                >
                  {SUDAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-slate-300">الجهة / المهنة *</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="الجامعة / الهيئة / المهنة"
                  className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-3 py-2 text-white focus:border-[#008B3D] focus:outline-none"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-slate-300">البريد أو رقم الهاتف *</span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={120}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="09xxxxxxxx أو البريد الإلكتروني"
                className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-3 py-2 text-white focus:border-[#008B3D] focus:outline-none"
              />
            </label>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#007229] py-2.5 text-sm font-bold text-white hover:bg-[#008b3d] disabled:opacity-60 cursor-pointer"
              >
                <UserCheck className="h-4 w-4" />
                <span>{busy ? 'جاري الحفظ...' : 'حفظ البيانات'}</span>
              </button>

              {!needsProfileSetup && (
                <button
                  type="button"
                  onClick={async () => {
                    await signOutUser();
                    closeAuthModal();
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-800/60 bg-red-950/30 px-3 py-2.5 text-xs font-semibold text-red-200 hover:bg-red-950/60 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>خروج</span>
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
