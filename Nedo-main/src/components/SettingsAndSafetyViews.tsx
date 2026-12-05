import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Ban,
  CheckCircle2,
  ChevronRight,
  Crown,
  HelpCircle,
  Lock,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  fetchMyVerificationRequests,
  fetchUsersByIds,
  submitReport,
  submitVerificationRequest,
  updateUserPrivateSettings,
  updateUserPublicProfile,
} from '../services/vybeData';
import type { ScreenRoute, UserPublic, VerificationRequest } from '../types/vybe';
import { UserAvatar } from './MediaImage';
import { PWAInstallButton } from './PWAInstallButton';

export const SettingsView: React.FC<{
  onNavigate: (route: ScreenRoute) => void;
}> = ({ onNavigate }) => {
  const {
    firebaseUser,
    profile,
    privateData,
    isAdmin,
    isSuperAdmin,
    adminRole,
    systemAuthority,
    authorityLoaded,
    needsSuperAdminProfileSync,
    syncSuperAdminProfile,
    logout,
    deleteAccount,
  } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const [syncingAdmin, setSyncingAdmin] = useState(false);
  const [claimError, setClaimError] = useState('');

  // Verification Request State
  const [verifyCategory, setVerifyCategory] = useState('Creator');
  const [verifyReason, setVerifyReason] = useState('');
  const [verifyPortfolio, setVerifyPortfolio] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [myVerifyReqs, setMyVerifyReqs] = useState<VerificationRequest[]>([]);

  const [notifPrefs, setNotifPrefs] = useState(
    privateData?.notificationPrefs || {
      follows: true,
      likes: true,
      comments: true,
      mentions: true,
      messages: true,
      community: true,
    }
  );

  useEffect(() => {
    if (!profile || profile.isVerified) return;
    fetchMyVerificationRequests(profile.uid)
      .then(setMyVerifyReqs)
      .catch(() => {});
  }, [profile?.uid, profile?.isVerified]);

  const handleToggleNotif = async (key: keyof typeof notifPrefs) => {
    const prev = notifPrefs;
    const updated = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(updated);
    setSettingsError('');
    if (profile) {
      try {
        await updateUserPrivateSettings(profile.uid, { notificationPrefs: updated });
      } catch (err) {
        setNotifPrefs(prev);
        setSettingsError(err instanceof Error ? err.message : t('errorGeneric'));
      }
    }
  };

  const hasPendingVerification = myVerifyReqs.some((r) => r.status === 'pending');

  return (
    <div className="space-y-5 max-w-3xl">
      <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
        {t('settingsTitle')}
      </h1>

      {settingsError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs text-rose-600">
          {settingsError}
        </div>
      )}

      {/* Platform Authority / Super Admin Setup */}
      {authorityLoaded && firebaseUser && systemAuthority?.superAdminUid === firebaseUser.uid && (
        <section className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-gradient-to-br from-amber-50/60 to-white dark:from-[#16192C] dark:to-[#0D1426] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
              {isSuperAdmin ? (
                <Crown className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
              <h2 className="font-display text-sm font-bold">{t('claimSuperAdminTitle')}</h2>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin_dashboard')}
                className="px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
              >
                {t('navAdmin')}
              </button>
            )}
          </div>

          {systemAuthority ? (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isSuperAdmin
                  ? 'Your account holds locked Root Super Admin authority on VYBE.'
                  : adminRole
                  ? `Your account holds ${adminRole.replace('_', ' ')} privileges assigned by the Super Admin.`
                  : 'Super Admin authority is securely bound and enforced by Firestore security rules.'}
              </p>
              {claimError && <p className="text-xs text-rose-600">{claimError}</p>}
              {needsSuperAdminProfileSync && (
                <button
                  type="button"
                  disabled={syncingAdmin}
                  onClick={async () => {
                    setSyncingAdmin(true);
                    setClaimError('');
                    try {
                      await syncSuperAdminProfile();
                    } catch (err) {
                      setClaimError(err instanceof Error ? err.message : t('errorGeneric'));
                    } finally {
                      setSyncingAdmin(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold min-h-[38px]"
                >
                  {syncingAdmin ? t('loading') : t('claimSuperAdminBtn')}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <p>{t('claimSuperAdminDesc')}</p>
              {firebaseUser && (
                <p className="font-mono text-[11px] bg-white/80 dark:bg-slate-900/70 border border-amber-200/80 dark:border-amber-900/50 rounded-xl px-3 py-2 select-all break-all">
                  Your Firebase Auth UID: {firebaseUser.uid}
                </p>
              )}
              <p className="text-[11px] text-slate-500">
                Client accounts cannot self-assign Super Admin. Create <code className="font-mono">system/authority</code> in Firebase Console or via an owner Admin SDK script with <code className="font-mono">superAdminUid</code> set to your UID.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Account Verification Request */}
      {profile && !profile.isVerified && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-3">
          <div className="flex items-center gap-2 text-blue-600 dark:text-cyan-400">
            <BadgeCheck className="w-5 h-5" />
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {t('verificationRequestTitle')}
            </h2>
          </div>

          {myVerifyReqs.length > 0 && (
            <div className="space-y-1.5">
              {myVerifyReqs.slice(0, 2).map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border border-slate-100 dark:border-slate-800 px-3 py-2 text-xs flex items-center justify-between gap-2"
                >
                  <span className="text-slate-700 dark:text-slate-200 truncate">
                    {r.category} — {r.reason}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md font-semibold uppercase shrink-0 ${
                      r.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-700'
                        : r.status === 'rejected'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          {!hasPendingVerification && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!profile || verifyReason.trim().length < 10) {
                  setVerifyError('Please write at least 10 characters explaining your request.');
                  return;
                }
                setVerifyBusy(true);
                setVerifyError('');
                try {
                  await submitVerificationRequest({
                    user: profile,
                    category: verifyCategory,
                    reason: verifyReason,
                    portfolioUrl: verifyPortfolio,
                  });
                  setVerifyReason('');
                  setVerifyPortfolio('');
                  const refreshed = await fetchMyVerificationRequests(profile.uid);
                  setMyVerifyReqs(refreshed);
                } catch (err) {
                  setVerifyError(err instanceof Error ? err.message : t('errorGeneric'));
                } finally {
                  setVerifyBusy(false);
                }
              }}
              className="space-y-2.5"
            >
              <select
                value={verifyCategory}
                onChange={(e) => setVerifyCategory(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              >
                <option value="Creator">{t('verifyTypeCreator')}</option>
                <option value="Artist & Musician">{t('verifyTypeArtist')}</option>
                <option value="Public Figure">{t('verifyTypePublicFigure')}</option>
                <option value="Brand & Studio">{t('verifyTypeBrand')}</option>
                <option value="Developer & Builder">{t('verifyTypeDeveloper')}</option>
              </select>
              <textarea
                rows={2}
                required
                minLength={10}
                maxLength={600}
                value={verifyReason}
                onChange={(e) => setVerifyReason(e.target.value)}
                placeholder="Tell moderators why your account should be verified..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <input
                type="url"
                value={verifyPortfolio}
                onChange={(e) => setVerifyPortfolio(e.target.value)}
                placeholder="Portfolio or official website URL (optional)"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              {verifyError && <p className="text-xs text-rose-600">{verifyError}</p>}
              <button
                type="submit"
                disabled={verifyBusy}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold min-h-[38px]"
              >
                {verifyBusy ? t('loading') : t('submit')}
              </button>
            </form>
          )}
        </section>
      )}

      {/* Appearance */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-4">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          {t('appearance')}
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['light', t('themeLight')],
              ['dark', t('themeDark')],
              ['system', t('themeSystem')],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={async () => {
                setTheme(mode);
                setSettingsError('');
                if (profile) {
                  try {
                    await updateUserPrivateSettings(profile.uid, { theme: mode });
                  } catch (err) {
                    setSettingsError(err instanceof Error ? err.message : t('errorGeneric'));
                  }
                }
              }}
              className={`py-2.5 rounded-xl text-xs font-semibold border transition-colors min-h-[44px] ${
                theme === mode
                  ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white pt-2">
          {t('languageLabel')}
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={async () => {
              setLanguage('en');
              setSettingsError('');
              if (profile) {
                try {
                  await updateUserPrivateSettings(profile.uid, { language: 'en' });
                } catch (err) {
                  setSettingsError(err instanceof Error ? err.message : t('errorGeneric'));
                }
              }
            }}
            className={`py-2.5 rounded-xl text-xs font-semibold border min-h-[44px] ${
              language === 'en'
                ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-cyan-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {t('languageEnglish')}
          </button>
          <button
            type="button"
            onClick={async () => {
              setLanguage('ar');
              setSettingsError('');
              if (profile) {
                try {
                  await updateUserPrivateSettings(profile.uid, { language: 'ar' });
                } catch (err) {
                  setSettingsError(err instanceof Error ? err.message : t('errorGeneric'));
                }
              }
            }}
            className={`py-2.5 rounded-xl text-xs font-semibold border min-h-[44px] ${
              language === 'ar'
                ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-cyan-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {t('languageArabic')}
          </button>
        </div>

        <div className="pt-2">
          <PWAInstallButton />
        </div>
      </section>

      {/* Notification Preferences */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-3">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          {t('notificationPrefsTitle')}
        </h2>
        {(Object.keys(notifPrefs) as Array<keyof typeof notifPrefs>).map((k) => (
          <label
            key={k}
            className="flex items-center justify-between py-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <span className="capitalize">{k}</span>
            <input
              type="checkbox"
              checked={notifPrefs[k]}
              onChange={() => handleToggleNotif(k)}
              className="w-4 h-4 accent-violet-600"
            />
          </label>
        ))}
      </section>

      {/* Navigation Links */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] divide-y divide-slate-100 dark:divide-slate-800">
        <button
          type="button"
          onClick={() => onNavigate('privacy_settings')}
          className="w-full p-4 flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-900/50"
        >
          <span className="inline-flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-violet-600 dark:text-cyan-400" />
            {t('privacySettingsTitle')}
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('blocked_users')}
          className="w-full p-4 flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-900/50"
        >
          <span className="inline-flex items-center gap-2.5">
            <Ban className="w-4 h-4 text-rose-500" />
            {t('blockedUsersTitle')}
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('help_support')}
          className="w-full p-4 flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-900/50"
        >
          <span className="inline-flex items-center gap-2.5">
            <HelpCircle className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
            {t('helpSupportTitle')}
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      </section>

      {/* Monetization Preview */}
      <section className="rounded-2xl border border-violet-200 dark:border-violet-900/60 bg-gradient-to-br from-violet-50/70 to-cyan-50/40 dark:from-[#12172E] dark:to-[#0D1426] p-5 space-y-3">
        <div className="flex items-center gap-2 text-violet-700 dark:text-cyan-300">
          <Crown className="w-5 h-5" />
          <h2 className="font-display text-sm font-bold">{t('monetizationPreviewTitle')}</h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300">{t('monetizationPreviewDesc')}</p>
        <div className="grid sm:grid-cols-3 gap-3 pt-1">
          {[
            { name: t('planFree'), price: '$0/mo', note: t('planFreeDesc') },
            { name: t('planPro'), price: t('comingSoon'), note: t('planProDesc') },
            { name: t('planCreatorStudio'), price: t('comingSoon'), note: t('planCreatorDesc') },
          ].map((tier) => (
            <div
              key={tier.name}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-3.5"
            >
              <p className="text-xs font-bold text-slate-900 dark:text-white">{tier.name}</p>
              <p className="mt-1 font-mono text-sm font-bold text-violet-600 dark:text-cyan-400">
                {tier.price}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">{tier.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Account Actions */}
      <section className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-white min-h-[44px]"
        >
          <LogOut className="w-4 h-4" />
          <span>{t('signOut')}</span>
        </button>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 min-h-[44px]"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t('deleteAccount')}</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs text-rose-600">{t('deleteAccountConfirm')}</span>
            <button
              type="button"
              disabled={deleteBusy}
              onClick={async () => {
                if (deleteBusy) return;
                setDeleteBusy(true);
                setSettingsError('');
                try {
                  await deleteAccount();
                } catch (err) {
                  setSettingsError(err instanceof Error ? err.message : t('errorGeneric'));
                } finally {
                  setDeleteBusy(false);
                }
              }}
              className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold disabled:opacity-60"
            >
              {deleteBusy ? t('loading') : t('confirm')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
            >
              {t('cancel')}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};

export const PrivacySettingsView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { profile, privateData } = useAuth();
  const { t, isRTL } = useLanguage();
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const [prefs, setPrefs] = useState(
    privateData?.privacySettings || {
      privateAccount: Boolean(profile?.isPrivateAccount),
      allowMessagesFrom: 'everyone' as 'everyone' | 'followers' | 'none',
      showActivityStatus: true,
      showReadReceipts: true,
      personalizedRecommendations: true,
      safeContentFilter: true,
    }
  );
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (privateData?.privacySettings) {
      setPrefs({
        ...privateData.privacySettings,
        privateAccount:
          typeof profile?.isPrivateAccount === 'boolean'
            ? profile.isPrivateAccount
            : privateData.privacySettings.privateAccount,
      });
    }
  }, [privateData?.privacySettings, profile?.isPrivateAccount]);

  const savePrefs = async (next: typeof prefs) => {
    const prev = prefs;
    setPrefs(next);
    setSaveError('');
    if (!profile) return;
    try {
      await Promise.all([
        updateUserPrivateSettings(profile.uid, { privacySettings: next }),
        updateUserPublicProfile(profile.uid, { isPrivateAccount: next.privateAccount }),
      ]);
    } catch (err) {
      setPrefs(prev);
      setSaveError(err instanceof Error ? err.message : t('errorGeneric'));
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300"
      >
        <BackIcon className="w-4 h-4" />
        <span>{t('back')}</span>
      </button>
      <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
        {t('privacySettingsTitle')}
      </h1>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-4">
        <label className="flex items-center justify-between text-sm text-slate-800 dark:text-slate-100">
          <span>{t('privateAccountToggle')}</span>
          <input
            type="checkbox"
            checked={prefs.privateAccount}
            onChange={() => savePrefs({ ...prefs, privateAccount: !prefs.privateAccount })}
            className="w-4 h-4 accent-violet-600"
          />
        </label>
        <label className="flex items-center justify-between text-sm text-slate-800 dark:text-slate-100">
          <span>{t('readReceiptsToggle')}</span>
          <input
            type="checkbox"
            checked={prefs.showReadReceipts}
            onChange={() => savePrefs({ ...prefs, showReadReceipts: !prefs.showReadReceipts })}
            className="w-4 h-4 accent-violet-600"
          />
        </label>
        <label className="flex items-center justify-between text-sm text-slate-800 dark:text-slate-100">
          <span>{t('safeFilterToggle')}</span>
          <input
            type="checkbox"
            checked={prefs.safeContentFilter}
            onChange={() => savePrefs({ ...prefs, safeContentFilter: !prefs.safeContentFilter })}
            className="w-4 h-4 accent-violet-600"
          />
        </label>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            {t('allowMessagesLabel')}
          </label>
          <select
            value={prefs.allowMessagesFrom}
            onChange={(e) =>
              savePrefs({
                ...prefs,
                allowMessagesFrom: e.target.value as 'everyone' | 'followers' | 'none',
              })
            }
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
          >
            <option value="everyone">Everyone</option>
            <option value="followers">Followers Only</option>
            <option value="none">No One</option>
          </select>
        </div>
        {saveError && <p className="text-xs text-rose-600">{saveError}</p>}
      </div>
    </div>
  );
};

export const HelpSupportView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { profile } = useAuth();
  const { t, isRTL } = useLanguage();
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const faqs = [
    {
      q: 'How do I verify my email or switch languages?',
      a: 'Open Settings to switch between English (LTR) and Arabic (RTL) anytime, or check the verification banner at the top of your feed.',
    },
    {
      q: 'How are my direct messages and personal details protected?',
      a: 'Your email and private settings live in an isolated private collection accessible only to you, and messages are restricted to conversation participants.',
    },
    {
      q: 'How do Marketplace transactions work?',
      a: 'In version 1, direct checkout is disabled so buyers and sellers coordinate safely through VYBE Direct Messages.',
    },
  ];

  return (
    <div className="space-y-5 max-w-2xl">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300"
      >
        <BackIcon className="w-4 h-4" />
        <span>{t('back')}</span>
      </button>

      <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
        {t('helpSupportTitle')}
      </h1>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-4">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          {t('faqTitle')}
        </h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {faqs.map((f, i) => (
            <div key={i} className="py-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{f.q}</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{f.a}</p>
            </div>
          ))}
        </div>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!profile || !subject.trim() || submitting) return;
          setSubmitting(true);
          setSubmitError('');
          try {
            await submitReport({
              reporterId: profile.uid,
              targetType: 'user',
              targetId: profile.uid,
              reason: `Support: ${subject.trim().slice(0, 60)}`,
              details: message,
            });
            setSent(true);
            setSubject('');
            setMessage('');
          } catch (err) {
            setSubmitError(err instanceof Error ? err.message : t('errorGeneric'));
          } finally {
            setSubmitting(false);
          }
        }}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-3"
      >
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          {t('supportFormTitle')}
        </h2>
        {sent && (
          <p className="text-xs text-emerald-600 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            <span>{t('reportSubmitted')}</span>
          </p>
        )}
        {submitError && <p className="text-xs text-rose-600">{submitError}</p>}
        <input
          type="text"
          required
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Topic"
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
        />
        <textarea
          rows={3}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Describe how we can help..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
        />
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded-xl bg-violet-600 text-white text-xs font-semibold disabled:opacity-60 min-h-[44px]"
        >
          {submitting ? t('loading') : t('submit')}
        </button>
      </form>
    </div>
  );
};

export const BlockedUsersView: React.FC<{
  blockedUserIds: string[];
  users: UserPublic[];
  usersMap?: Record<string, UserPublic>;
  onUnblock: (uid: string) => void;
  onBack: () => void;
}> = ({ blockedUserIds, users, usersMap, onUnblock, onBack }) => {
  const { t, isRTL } = useLanguage();
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const [fetchedUsers, setFetchedUsers] = useState<Record<string, UserPublic>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const missing = blockedUserIds.filter(
      (uid) => !usersMap?.[uid] && !users.some((u) => u.uid === uid) && !fetchedUsers[uid]
    );
    if (missing.length === 0) return;
    let active = true;
    setLoading(true);
    fetchUsersByIds(missing)
      .then((list) => {
        if (!active) return;
        setFetchedUsers((prev) => {
          const next = { ...prev };
          list.forEach((u) => {
            next[u.uid] = u;
          });
          return next;
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [blockedUserIds, users, usersMap]);

  const blocked = blockedUserIds.map((uid) => {
    const found = usersMap?.[uid] || fetchedUsers[uid] || users.find((u) => u.uid === uid);
    return (
      found || {
        uid,
        displayName: 'VYBE User',
        username: uid.slice(0, 12),
        photoURL: '',
      }
    );
  });

  return (
    <div className="space-y-5 max-w-2xl">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300"
      >
        <BackIcon className="w-4 h-4" />
        <span>{t('back')}</span>
      </button>
      <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
        {t('blockedUsersTitle')}
      </h1>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] divide-y divide-slate-100 dark:divide-slate-800">
        {loading && blocked.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{t('loading')}</p>
        ) : blocked.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{t('noBlockedUsers')}</p>
        ) : (
          blocked.map((u) => (
            <div key={u.uid} className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <UserAvatar src={u.photoURL} name={u.displayName} />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {u.displayName}
                  </p>
                  <p className="text-xs text-slate-500">@{u.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onUnblock(u.uid)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                {t('unblockUser')}
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const ReportContentModal: React.FC<{
  targetType: 'post' | 'user' | 'product' | 'community';
  targetId: string;
  onClose: () => void;
}> = ({ targetType, targetId, onClose }) => {
  const { profile } = useAuth();
  const { t } = useLanguage();
  const [reason, setReason] = useState('Spam or misleading');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || busy) return;
    setBusy(true);
    setSubmitError('');
    try {
      await submitReport({
        reporterId: profile.uid,
        targetType,
        targetId,
        reason,
        details,
      });
      setDone(true);
      setTimeout(onClose, 1200);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-6 shadow-xl">
        <div className="flex items-center gap-2 text-amber-600 mb-3">
          <ShieldAlert className="w-5 h-5" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {t('reportContentTitle')}
          </h2>
        </div>

        {done ? (
          <p className="text-sm text-emerald-600 py-4">{t('reportSubmitted')}</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('reportReason')}
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              >
                <option value="Spam or misleading">Spam or misleading</option>
                <option value="Harassment or hate speech">Harassment or hate speech</option>
                <option value="Inappropriate content">Inappropriate content</option>
                <option value="Counterfeit or scam listing">Counterfeit or scam listing</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('reportDetails')}
              </label>
              <textarea
                rows={3}
                maxLength={600}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
            {submitError && <p className="text-xs text-rose-600">{submitError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold"
              >
                {busy ? t('loading') : t('submit')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
