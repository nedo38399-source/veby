import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, Mail, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { VybeLogo } from './VybeLogo';
import { MediaImage } from './MediaImage';
import { PWAInstallButton } from './PWAInstallButton';
import { isUsernameAvailable } from '../services/vybeData';
import heroCommunityImg from '../assets/images/vybe_hero_community_1795801852626.jpg';

export type AuthScreenMode = 'login' | 'signup' | 'forgot_password';

export const AuthScreens: React.FC<{
  mode: AuthScreenMode;
  onChangeMode: (m: AuthScreenMode) => void;
}> = ({ mode, onChangeMode }) => {
  const {
    loginWithGoogle,
    loginWithApple,
    loginWithEmail,
    registerWithEmail,
    sendPasswordReset,
    authError,
    clearAuthError,
  } = useAuth();
  const { t, language, setLanguage, isRTL } = useLanguage();
  const { resolvedTheme, setTheme } = useTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameTaken, setUsernameTaken] = useState(false);
  const [country, setCountry] = useState('Global');
  const [busy, setBusy] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);

  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setResetSuccess(false);
    try {
      if (mode === 'signup' && !(await isUsernameAvailable(username))) { setUsernameTaken(true); throw new Error('usernameTaken'); }
      if (mode === 'login') {
        await loginWithEmail(email, password);
      } else if (mode === 'signup') {
        await registerWithEmail({ email, password, displayName, username, country });
      } else {
        await sendPasswordReset(email);
        setResetSuccess(true);
      }
    } catch {
      // handled in authError
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#070B19] flex flex-col">
      <header className="max-w-6xl w-full mx-auto px-6 py-4 flex items-center justify-between gap-6">
        <VybeLogo />
        <div className="flex items-center gap-2">
          <button
            onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 min-h-[40px]"
          >
            {language === 'en' ? 'العربية' : 'English'}
          </button>
          <button
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 min-h-[40px]"
          >
            {resolvedTheme === 'dark' ? t('themeLight') : t('themeDark')}
          </button>
          <PWAInstallButton compact />
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 grid lg:grid-cols-2 gap-10 items-center">
        <div className="hidden lg:block space-y-5">
          <div className="aspect-[16/10] rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800">
            <MediaImage
              src={heroCommunityImg}
              alt="VYBE Creators"
            />
          </div>
          <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white text-balance">
            {t('tagline')}
          </h2>
          <p className="text-slate-600 dark:text-slate-300 text-base leading-relaxed">
            {t('onboard1Desc')}
          </p>
        </div>

        <div className="w-full max-w-md mx-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-6 sm:p-8 shadow-sm">
          {mode === 'forgot_password' && (
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                onChangeMode('login');
              }}
              className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-violet-600"
            >
              <BackIcon className="w-4 h-4" />
              <span>{t('back')}</span>
            </button>
          )}

          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {mode === 'login'
              ? t('welcomeBack')
              : mode === 'signup'
              ? t('createAccount')
              : t('resetPasswordTitle')}
          </h1>
          {mode === 'forgot_password' && (
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {t('resetPasswordDesc')}
            </p>
          )}

          {authError && (
            <div className="mt-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300">
              <p className="font-medium">{language === 'ar' ? (authError.includes('already exists') ? 'يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل.' : authError === 'usernameTaken' ? t('usernameTaken') : authError.includes('Invalid email or password') ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' : authError.includes('at least 6 characters') ? 'يجب ألا تقل كلمة المرور عن 6 أحرف.' : authError.includes('Firebase Console') ? 'طريقة تسجيل الدخول هذه غير مفعّلة حالياً.' : t('errorGeneric')) : (authError === 'usernameTaken' ? t('usernameTaken') : authError)}</p>
              {authError.includes('Firebase Console') && (
                <p className="mt-1 opacity-80">{t('providerSetupHint')}</p>
              )}
            </div>
          )}

          {resetSuccess && (
            <div className="mt-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{t('resetLinkSent')}</span>
            </div>
          )}

          {mode !== 'forgot_password' && (
            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await loginWithGoogle();
                  } catch {
                    // handled
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 py-2.5 px-4 text-sm font-medium text-slate-900 dark:text-white transition-colors min-h-[44px]"
              >
                <svg aria-hidden="true" viewBox="0 0 48 48" className="w-5 h-5"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 3.05 13.22l7.98 6.19C12.93 13.72 18.02 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.91c-.58 2.96-2.25 5.48-4.73 7.18l7.72 5.99c4.5-4.16 7.08-10.29 7.08-17.64Z"/><path fill="#FBBC05" d="M11.03 28.59A14.4 14.4 0 0 1 10.25 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.93 7.55 3.05 10.78l7.98-6.19Z"/><path fill="#34A853" d="M24 48c6.47 0 11.91-2.13 15.88-5.81l-7.72-5.99c-2.14 1.44-4.88 2.3-8.16 2.3-5.98 0-11.07-4.22-12.97-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>
                <span>{t('continueWithGoogle')}</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await loginWithApple();
                  } catch {
                    // handled
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white py-2.5 px-4 text-sm font-medium text-white dark:text-slate-900 transition-colors min-h-[44px]"
              >
                <span>{t('continueWithApple')}</span>
              </button>

              <div className="relative py-2 flex items-center">
                <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                <span className="px-3 text-xs text-slate-400">{t('orDivider')}</span>
                <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('displayName')}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute start-3 top-3.5" />
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full ps-9 pe-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {t('username')}
                    </label>
                    <input
                      type="text"
                      required
                      pattern="[a-zA-Z0-9_.]{3,30}"
                      value={username}
                      onChange={(e) => { setUsername(e.target.value.replace(/^@+/, '')); setUsernameTaken(false); }}
                      onBlur={async () => { try { setUsernameTaken(!(await isUsernameAvailable(username))); } catch { setUsernameTaken(false); } }}
                      placeholder="alex_vybe"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                    {usernameTaken && <p className="mt-1 text-xs text-rose-600">{t('usernameTaken')}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {t('country')}
                    </label>
                    <select
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                    >
                      <option value="Global">{t('countryGlobal')}</option>
                      {[{name:'Egypt',key:'countryEgypt'},{name:'Saudi Arabia',key:'countrySaudiArabia'},{name:'United Arab Emirates',key:'countryUAE'},{name:'Kuwait',key:'countryKuwait'},{name:'Qatar',key:'countryQatar'},{name:'Bahrain',key:'countryBahrain'},{name:'Oman',key:'countryOman'},{name:'Jordan',key:'countryJordan'},{name:'Lebanon',key:'countryLebanon'},{name:'Iraq',key:'countryIraq'},{name:'Morocco',key:'countryMorocco'},{name:'Algeria',key:'countryAlgeria'},{name:'Tunisia',key:'countryTunisia'},{name:'Libya',key:'countryLibya'},{name:'Sudan',key:'countrySudan'},{name:'United States',key:'countryUSA'},{name:'United Kingdom',key:'countryUK'},{name:'Canada',key:'countryCanada'},{name:'Australia',key:'countryAustralia'},{name:'India',key:'countryIndia'},{name:'Pakistan',key:'countryPakistan'},{name:'Turkey',key:'countryTurkey'},{name:'Germany',key:'countryGermany'},{name:'France',key:'countryFrance'},{name:'Italy',key:'countryItaly'},{name:'Spain',key:'countrySpain'},{name:'Brazil',key:'countryBrazil'},{name:'Nigeria',key:'countryNigeria'},{name:'South Africa',key:'countrySouthAfrica'}].map(({name,key}) => <option key={name} value={name}>{t(key as any)}</option>)}
                    </select>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('email')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute start-3 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full ps-9 pe-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
            </div>

            {mode !== 'forgot_password' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('password')}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        clearAuthError();
                        onChangeMode('forgot_password');
                      }}
                      className="text-xs font-medium text-violet-600 dark:text-cyan-400 hover:underline"
                    >
                      {t('forgotPassword')}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute start-3 top-3.5" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full ps-9 pe-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input type="checkbox" required checked={legalAccepted} onChange={(e) => setLegalAccepted(e.target.checked)} className="mt-0.5 accent-violet-600" />
                <span>{t('agreeLegal')} <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-violet-600 dark:text-cyan-400 underline">{t('termsOfService')}</a> · <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-violet-600 dark:text-cyan-400 underline">{t('privacyPolicy')}</a></span>
              </label>
            )}
            <button
              type="submit"
              disabled={busy || (mode === 'signup' && !legalAccepted)}
              className="w-full mt-2 py-3 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-700 hover:to-blue-700 text-white font-semibold text-sm transition-all disabled:opacity-60 min-h-[44px]"
            >
              {busy
                ? t('loading')
                : mode === 'login'
                ? t('signIn')
                : mode === 'signup'
                ? t('signUp')
                : t('sendResetLink')}
            </button>
          </form>

          {mode !== 'forgot_password' && (
            <p className="mt-5 text-center text-xs text-slate-600 dark:text-slate-400">
              {mode === 'login' ? t('noAccount') : t('haveAccount')}{' '}
              <button
                type="button"
                onClick={() => {
                  clearAuthError();
                  onChangeMode(mode === 'login' ? 'signup' : 'login');
                }}
                className="font-semibold text-violet-600 dark:text-cyan-400 hover:underline"
              >
                {mode === 'login' ? t('signUp') : t('signIn')}
              </button>
            </p>
          )}
        </div>
      </main>
      <footer className="w-full max-w-6xl mx-auto px-6 pb-6 flex justify-center gap-5 text-xs text-slate-500">
        <a href="/terms" target="_blank" rel="noopener noreferrer" className="hover:text-violet-600 underline">{t('termsOfService')}</a>
        <a href="/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-violet-600 underline">{t('privacyPolicy')}</a>
      </footer>
    </div>
  );
};
