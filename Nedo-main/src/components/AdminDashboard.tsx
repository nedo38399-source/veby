import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  Ban,
  BarChart3,
  CheckCircle,
  Crown,
  ExternalLink,
  FileCheck2,
  History,
  KeyRound,
  Megaphone,
  Scale,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  adminCreateAd,
  adminListAds,
  adminListAllUsers,
  adminListAppeals,
  adminListAuditLogs,
  adminListReports,
  adminListStaffRoles,
  adminListVerificationRequests,
  adminResolveReport,
  adminReviewAppeal,
  adminReviewVerificationRequest,
  adminSaveAppSettings,
  adminToggleAdStatus,
  adminUpdateUserModeration,
  deletePost,
  getGlobalAppSettings,
  logAdminAction,
  superAdminGrantOrUpdateRole,
  superAdminRevokeRole,
  updateMarketplaceProductStatus,
  type AdminActorContext,
} from '../services/vybeData';
import {
  ALL_ADMIN_PERMISSIONS,
  type AdminPermission,
  type AdminRecord,
  type Advertisement,
  type AuditLogEntry,
  type Community,
  type ContentAppeal,
  type MarketplaceProduct,
  type Post,
  type ReportItem,
  type UserPublic,
  type VerificationRequest,
} from '../types/vybe';
import { formatRelativeTime, sanitizeExternalUrl } from '../utils/imageCompressor';
import { UserAvatar } from './MediaImage';

interface AdminDashboardProps {
  posts: Post[];
  communities: Community[];
  products: MarketplaceProduct[];
}

type AdminTab =
  | 'overview'
  | 'users'
  | 'reports'
  | 'verifications'
  | 'appeals'
  | 'content'
  | 'ads'
  | 'settings'
  | 'audit_logs'
  | 'roles';

const PERMISSION_LABELS: Record<AdminPermission, string> = {
  manage_users: 'Manage Users (Verify / Suspend)',
  moderate_reports: 'Moderate Reports Queue',
  manage_content: 'Moderate Posts & Marketplace',
  manage_ads: 'Manage Sponsored Ads',
  manage_settings: 'Manage Platform Settings',
  review_verifications: 'Review Verification Requests',
  review_appeals: 'Review Moderation Appeals',
  view_audit_logs: 'View Audit Logs',
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  posts,
  communities,
  products,
}) => {
  const {
    firebaseUser,
    profile,
    isAdmin,
    isSuperAdmin,
    adminRole,
    hasPermission,
    systemAuthority,
  } = useAuth();
  const { t, language } = useLanguage();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<UserPublic[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [verifications, setVerifications] = useState<VerificationRequest[]>([]);
  const [appeals, setAppeals] = useState<ContentAppeal[]>([]);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [staffRoles, setStaffRoles] = useState<AdminRecord[]>([]);

  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'verified' | 'suspended' | 'staff'>('all');
  const [suspendTarget, setSuspendTarget] = useState<UserPublic | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [allowRegistrations, setAllowRegistrations] = useState(true);
  const [monetizationEnabled, setMonetizationEnabled] = useState(true);
  const [featuredHashtagsInput, setFeaturedHashtagsInput] = useState('vybe, design, music, creators');
  const [settingsSaved, setSettingsSaved] = useState(false);

  const [sponsorName, setSponsorName] = useState('');
  const [adTitle, setAdTitle] = useState('');
  const [adBody, setAdBody] = useState('');
  const [adCta, setAdCta] = useState('Explore');
  const [adUrl, setAdUrl] = useState('https://example.com');
  const [adBudget, setAdBudget] = useState('500');

  // Role management state (Super Admin only)
  const [roleTargetUid, setRoleTargetUid] = useState('');
  const [selectedRole, setSelectedRole] = useState<'admin' | 'moderator'>('moderator');
  const [selectedPerms, setSelectedPerms] = useState<AdminPermission[]>([
    'moderate_reports',
    'manage_content',
  ]);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState('');

  const actorContext: AdminActorContext | undefined = useMemo(() => {
    if (!profile || !adminRole) return undefined;
    return {
      uid: profile.uid,
      displayName: profile.displayName,
      role: adminRole,
      photoURL: profile.photoURL,
    };
  }, [profile, adminRole]);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setError('');
    try {
      const canReadUsers = isSuperAdmin || hasPermission('manage_users');
      const partialFailures: string[] = [];
      const captureList = async <T,>(label: string, fn: () => Promise<T[]>): Promise<T[]> => {
        try {
          return await fn();
        } catch (err) {
          partialFailures.push(
            err instanceof Error && err.message ? `${label}: ${err.message}` : label
          );
          return [];
        }
      };

      const [uList, rList, vList, apList, aList, logList, staffList, appCfg] = await Promise.all([
        canReadUsers ? captureList('users', adminListAllUsers) : Promise.resolve([]),
        hasPermission('moderate_reports') ? captureList('reports', adminListReports) : Promise.resolve([]),
        hasPermission('review_verifications')
          ? captureList('verifications', adminListVerificationRequests)
          : Promise.resolve([]),
        hasPermission('review_appeals') ? captureList('appeals', adminListAppeals) : Promise.resolve([]),
        hasPermission('manage_ads') ? captureList('ads', adminListAds) : Promise.resolve([]),
        hasPermission('view_audit_logs')
          ? captureList('audit_logs', () => adminListAuditLogs(80))
          : Promise.resolve([]),
        canReadUsers ? captureList('admins', adminListStaffRoles) : Promise.resolve([]),
        getGlobalAppSettings(),
      ]);
      setUsers(uList);
      setReports(rList);
      setVerifications(vList);
      setAppeals(apList);
      setAds(aList);
      setAuditLogs(logList);
      setStaffRoles(staffList);
      if (appCfg) {
        setMaintenanceMode(appCfg.maintenanceMode);
        setAllowRegistrations(appCfg.allowRegistrations);
        setMonetizationEnabled(appCfg.monetizationEnabled);
        if (appCfg.featuredHashtags?.length) {
          setFeaturedHashtagsInput(appCfg.featuredHashtags.join(', '));
        }
      }
      if (partialFailures.length > 0) {
        setError(`${t('partialLoadWarning')} (${partialFailures.join('; ')})`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errorGeneric'));
    }
  }, [isAdmin, isSuperAdmin, hasPermission, t]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-8 text-center">
        <Shield className="w-8 h-8 text-rose-600 mx-auto mb-2" />
        <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
          {t('adminDenied')}
        </p>
      </div>
    );
  }

  const staffMap = new Map(staffRoles.map((s) => [s.uid, s]));

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.displayName.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.username.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.uid.toLowerCase().includes(userSearch.toLowerCase());
    if (!matchesSearch) return false;
    if (userFilter === 'verified') return u.isVerified;
    if (userFilter === 'suspended') return u.isSuspended;
    if (userFilter === 'staff') return staffMap.has(u.uid);
    return true;
  });

  const pendingReports = reports.filter((r) => r.status === 'pending');
  const pendingVerifications = verifications.filter((v) => v.status === 'pending');
  const pendingAppeals = appeals.filter((a) => a.status === 'pending');

  const totalLikes = posts.reduce((acc, p) => acc + (p.likesCount || 0), 0);
  const totalComments = posts.reduce((acc, p) => acc + (p.commentsCount || 0), 0);
  const totalShares = posts.reduce((acc, p) => acc + (p.sharesCount || 0), 0);
  const verifiedUsersCount = users.filter((u) => u.isVerified).length;
  const suspendedUsersCount = users.filter((u) => u.isSuspended).length;
  const totalAdImpressions = ads.reduce((acc, a) => acc + (a.impressions || 0), 0);
  const totalAdClicks = ads.reduce((acc, a) => acc + (a.clicks || 0), 0);
  const avgAdCtr =
    totalAdImpressions > 0 ? ((totalAdClicks / totalAdImpressions) * 100).toFixed(2) : '0.00';

  const availableTabs: Array<{ id: AdminTab; label: string; visible: boolean }> = [
    { id: 'overview', label: t('adminOverview'), visible: true },
    {
      id: 'users',
      label: `${t('adminUsers')} (${users.length})`,
      visible: hasPermission('manage_users'),
    },
    {
      id: 'reports',
      label: `${t('adminReports')} (${pendingReports.length})`,
      visible: hasPermission('moderate_reports'),
    },
    {
      id: 'verifications',
      label: `${t('adminVerifications')} (${pendingVerifications.length})`,
      visible: hasPermission('review_verifications'),
    },
    {
      id: 'appeals',
      label: `${t('adminAppeals')} (${pendingAppeals.length})`,
      visible: hasPermission('review_appeals'),
    },
    {
      id: 'content',
      label: t('adminContent'),
      visible: hasPermission('manage_content'),
    },
    {
      id: 'ads',
      label: t('adminAds'),
      visible: hasPermission('manage_ads'),
    },
    {
      id: 'settings',
      label: t('adminSettings'),
      visible: hasPermission('manage_settings'),
    },
    {
      id: 'audit_logs',
      label: t('adminAuditLogs'),
      visible: hasPermission('view_audit_logs'),
    },
    {
      id: 'roles',
      label: t('adminRoles'),
      visible: isSuperAdmin,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {t('adminTitle')}
            </h1>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold uppercase ${
                isSuperAdmin
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-cyan-300'
              }`}
            >
              {isSuperAdmin ? <Crown className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />}
              <span>{adminRole?.replace('_', ' ')}</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Firestore RBAC enforced · {firebaseUser?.email || profile?.username}
          </p>
        </div>
        <button
          type="button"
          onClick={loadAdminData}
          className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium min-h-[40px] hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-900 p-3 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Admin Navigation Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {availableTabs
          .filter((item) => item.visible)
          .map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap min-h-[40px] transition-colors ${
                tab === item.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
      </div>

      {/* OVERVIEW & PLATFORM ANALYTICS */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: t('adminUsers'), value: users.length, sub: `${verifiedUsersCount} verified · ${suspendedUsersCount} suspended` },
              { label: t('posts'), value: posts.length, sub: `${totalLikes} likes · ${totalComments} comments` },
              { label: t('adminReports'), value: pendingReports.length, sub: `${pendingAppeals.length} appeals · ${pendingVerifications.length} verify reqs` },
              { label: t('adminAds'), value: ads.filter((a) => a.status === 'active').length, sub: `${totalAdImpressions} impr · ${avgAdCtr}% CTR` },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5"
              >
                <p className="text-xs text-slate-500">{stat.label}</p>
                <p className="mt-2 font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {stat.value}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">{stat.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-3">
              <h2 className="font-display text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <BarChart3 className="w-4 h-4 text-violet-600" />
                <span>Platform Engagement Breakdown</span>
              </h2>
              <div className="space-y-2.5 text-xs">
                {[
                  { label: 'Total Likes', val: totalLikes, color: 'bg-rose-500' },
                  { label: 'Total Comments', val: totalComments, color: 'bg-violet-600' },
                  { label: 'Total Shares', val: totalShares, color: 'bg-cyan-500' },
                  { label: 'Active Marketplace Listings', val: products.filter((p) => p.status === 'active').length, color: 'bg-emerald-500' },
                ].map((row) => {
                  const max = Math.max(1, totalLikes, totalComments, totalShares, products.length);
                  const pct = Math.min(100, Math.round((row.val / max) * 100));
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between text-slate-600 dark:text-slate-300">
                        <span>{row.label}</span>
                        <span className="font-mono font-semibold tabular-nums">{row.val}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className={`h-full ${row.color} rounded-full`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-3">
              <h2 className="font-display text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <Activity className="w-4 h-4 text-emerald-600" />
                <span>Security & Authority Status</span>
              </h2>
              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span>Super Admin Authority Lock</span>
                  <span className="font-mono text-emerald-600 font-semibold">
                    {systemAuthority ? 'LOCKED' : 'UNCLAIMED'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span>Root Super Admin UID</span>
                  <span className="font-mono text-[11px] truncate max-w-[180px]">
                    {systemAuthority?.superAdminUid || 'Pending'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span>Appointed Staff Accounts</span>
                  <span className="font-mono font-semibold tabular-nums">{staffRoles.length}</span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span>Recent Audit Log Entries</span>
                  <span className="font-mono font-semibold tabular-nums">{auditLogs.length}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* USERS MODERATION */}
      {tab === 'users' && hasPermission('manage_users') && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Filter users by name, @handle, or UID..."
              className="flex-1 min-w-[220px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] text-sm"
            />
            {(['all', 'verified', 'suspended', 'staff'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setUserFilter(f)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold capitalize ${
                  userFilter === f
                    ? 'bg-violet-600 text-white'
                    : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {suspendTarget && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 p-4 space-y-3">
              <p className="text-xs font-bold text-rose-800 dark:text-rose-200">
                Suspend @{suspendTarget.username} — provide a clear moderation reason (visible to user for appeals):
              </p>
              <input
                type="text"
                maxLength={300}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Reason for suspension (e.g., Repeated spam or policy violation)..."
                className="w-full px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={async () => {
                    if (busyAction) return;
                    setBusyAction(true);
                    setError('');
                    try {
                      await adminUpdateUserModeration(
                        suspendTarget.uid,
                        { isSuspended: true, suspensionReason: suspendReason.trim() },
                        actorContext
                      );
                      setSuspendTarget(null);
                      setSuspendReason('');
                      await loadAdminData();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : t('errorGeneric'));
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold disabled:opacity-60"
                >
                  Confirm Suspension
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSuspendTarget(null);
                    setSuspendReason('');
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                >
                  {t('cancel')}
                </button>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] divide-y divide-slate-100 dark:divide-slate-800">
            {filteredUsers.map((u) => {
              const staffInfo = staffMap.get(u.uid);
              const targetIsSuperAdmin =
                u.uid === systemAuthority?.superAdminUid || staffInfo?.role === 'super_admin';
              return (
                <div key={u.uid} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar src={u.photoURL} name={u.displayName} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {u.displayName}{' '}
                        {u.isVerified ? '· Verified' : ''}{' '}
                        {u.isSuspended ? '· Suspended' : ''}{' '}
                        {staffInfo ? `· ${staffInfo.role.toUpperCase()}` : ''}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        @{u.username} · {u.followersCount} {t('followers')} · {u.uid}
                      </p>
                      {u.isSuspended && u.suspensionReason && (
                        <p className="text-[11px] text-rose-600 mt-0.5">{u.suspensionReason}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        if (busyAction) return;
                        setBusyAction(true);
                        setError('');
                        try {
                          await adminUpdateUserModeration(
                            u.uid,
                            { isVerified: !u.isVerified },
                            actorContext
                          );
                          await loadAdminData();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : t('errorGeneric'));
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-60"
                    >
                      <BadgeCheck className="w-3.5 h-3.5 text-blue-600" />
                      <span>{u.isVerified ? 'Unverify' : t('verifyUser')}</span>
                    </button>
                    {!targetIsSuperAdmin && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={async () => {
                          if (u.isSuspended) {
                            if (busyAction) return;
                            setBusyAction(true);
                            setError('');
                            try {
                              await adminUpdateUserModeration(
                                u.uid,
                                { isSuspended: false },
                                actorContext
                              );
                              await loadAdminData();
                            } catch (err) {
                              setError(err instanceof Error ? err.message : t('errorGeneric'));
                            } finally {
                              setBusyAction(false);
                            }
                          } else {
                            setSuspendTarget(u);
                            setSuspendReason('');
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium disabled:opacity-60 ${
                          u.isSuspended
                            ? 'bg-emerald-600 text-white'
                            : 'bg-rose-600 text-white'
                        }`}
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>{u.isSuspended ? t('unsuspendUser') : t('suspendUser')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* REPORTS QUEUE */}
      {tab === 'reports' && hasPermission('moderate_reports') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] divide-y divide-slate-100 dark:divide-slate-800">
          {reports.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No reports in queue.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-amber-600 uppercase">
                    {r.targetType} · {r.status}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    {r.reason}
                  </p>
                  {r.details && <p className="text-xs text-slate-500 mt-0.5">{r.details}</p>}
                  <p className="text-[11px] font-mono text-slate-400 mt-1">Target: {r.targetId}</p>
                </div>
                {r.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    {r.targetType === 'post' && hasPermission('manage_content') && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={async () => {
                          if (!profile || busyAction) return;
                          setBusyAction(true);
                          setError('');
                          try {
                            await deletePost(r.targetId, '', profile.uid);
                            if (actorContext) {
                              await logAdminAction({
                                actor: actorContext,
                                action: 'remove_reported_post',
                                targetType: 'post',
                                targetId: r.targetId,
                                summary: `Removed reported post ${r.targetId}`,
                              });
                            }
                            await adminResolveReport(r.id, 'resolved', profile.uid, actorContext);
                            await loadAdminData();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : t('errorGeneric'));
                          } finally {
                            setBusyAction(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-medium disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('removeContent')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        if (!profile || busyAction) return;
                        setBusyAction(true);
                        setError('');
                        try {
                          await adminResolveReport(r.id, 'resolved', profile.uid, actorContext);
                          await loadAdminData();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : t('errorGeneric'));
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-60"
                    >
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{t('resolveReport')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        if (!profile || busyAction) return;
                        setBusyAction(true);
                        setError('');
                        try {
                          await adminResolveReport(r.id, 'dismissed', profile.uid, actorContext);
                          await loadAdminData();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : t('errorGeneric'));
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-60"
                    >
                      <XCircle className="w-3.5 h-3.5 text-slate-500" />
                      <span>{t('dismissReport')}</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* VERIFICATION REQUESTS */}
      {tab === 'verifications' && hasPermission('review_verifications') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] divide-y divide-slate-100 dark:divide-slate-800">
          {verifications.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No verification requests submitted yet.
            </p>
          ) : (
            verifications.map((req) => (
              <div key={req.id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileCheck2 className="w-4 h-4 text-blue-600" />
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {req.displayName} (@{req.username})
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {req.category} · {req.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{req.reason}</p>
                    {req.portfolioUrl && (
                      <a
                        href={sanitizeExternalUrl(req.portfolioUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-xs text-violet-600 dark:text-cyan-400 hover:underline"
                      >
                        <span>{req.portfolioUrl}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formatRelativeTime(req.createdAt, language)}
                  </span>
                </div>

                {req.status === 'pending' && actorContext && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={reviewNotes[req.id] || ''}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="Optional reviewer note..."
                      className="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        if (busyAction) return;
                        setBusyAction(true);
                        setError('');
                        try {
                          await adminReviewVerificationRequest({
                            request: req,
                            decision: 'approved',
                            reviewerNote: reviewNotes[req.id],
                            actor: actorContext,
                          });
                          await loadAdminData();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : t('errorGeneric'));
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold disabled:opacity-60"
                    >
                      Approve & Verify
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        if (busyAction) return;
                        setBusyAction(true);
                        setError('');
                        try {
                          await adminReviewVerificationRequest({
                            request: req,
                            decision: 'rejected',
                            reviewerNote: reviewNotes[req.id],
                            actor: actorContext,
                          });
                          await loadAdminData();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : t('errorGeneric'));
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold disabled:opacity-60"
                    >
                      Decline
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* APPEALS QUEUE */}
      {tab === 'appeals' && hasPermission('review_appeals') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] divide-y divide-slate-100 dark:divide-slate-800">
          {appeals.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No moderation appeals in queue.
            </p>
          ) : (
            appeals.map((apl) => (
              <div key={apl.id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Scale className="w-4 h-4 text-amber-600" />
                      <span className="text-xs font-bold uppercase text-amber-600">
                        {apl.targetType.replace('_', ' ')} · {apl.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                      {apl.reason}
                    </p>
                    {apl.details && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {apl.details}
                      </p>
                    )}
                    <p className="text-[11px] font-mono text-slate-400 mt-1">
                      User: {apl.userId} · Target: {apl.targetId}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formatRelativeTime(apl.createdAt, language)}
                  </span>
                </div>

                {apl.status === 'pending' && actorContext && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={reviewNotes[apl.id] || ''}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({ ...prev, [apl.id]: e.target.value }))
                      }
                      placeholder="Reviewer decision note..."
                      className="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        if (busyAction) return;
                        setBusyAction(true);
                        setError('');
                        try {
                          await adminReviewAppeal({
                            appeal: apl,
                            decision: 'approved',
                            reviewerNote: reviewNotes[apl.id],
                            actor: actorContext,
                          });
                          await loadAdminData();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : t('errorGeneric'));
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold disabled:opacity-60"
                    >
                      Approve & Restore
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        if (busyAction) return;
                        setBusyAction(true);
                        setError('');
                        try {
                          await adminReviewAppeal({
                            appeal: apl,
                            decision: 'rejected',
                            reviewerNote: reviewNotes[apl.id],
                            actor: actorContext,
                          });
                          await loadAdminData();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : t('errorGeneric'));
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold disabled:opacity-60"
                    >
                      Uphold Decision
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* COMMUNITIES & MARKETPLACE CONTENT */}
      {tab === 'content' && hasPermission('manage_content') && (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-4 space-y-3">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <Users className="w-4 h-4 text-violet-600" />
              <span>
                {t('navCommunities')} ({communities.length})
              </span>
            </h2>
            {communities.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"
              >
                <span className="font-medium text-slate-900 dark:text-white">{c.name}</span>
                <span className="text-slate-500 tabular-nums">{c.membersCount} members</span>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-4 space-y-3">
            <h2 className="font-display text-sm font-bold">
              {t('navMarketplace')} ({products.length})
            </h2>
            {products.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"
              >
                <span className="font-medium text-slate-900 dark:text-white truncate">
                  {p.title}
                </span>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={async () => {
                    if (busyAction) return;
                    setBusyAction(true);
                    setError('');
                    try {
                      await updateMarketplaceProductStatus(p.id, 'removed');
                      if (actorContext) {
                        await logAdminAction({
                          actor: actorContext,
                          action: 'remove_marketplace_product',
                          targetType: 'product',
                          targetId: p.id,
                          summary: `Removed marketplace listing "${p.title}"`,
                        });
                      }
                      await loadAdminData();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : t('errorGeneric'));
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className="text-rose-600 hover:underline disabled:opacity-60 shrink-0"
                >
                  {t('removeContent')}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SPONSORED ADS & ANALYTICS */}
      {tab === 'ads' && hasPermission('manage_ads') && (
        <div className="grid lg:grid-cols-2 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busyAction) return;
              setBusyAction(true);
              setError('');
              try {
                await adminCreateAd(
                  {
                    sponsorName,
                    title: adTitle,
                    body: adBody,
                    ctaLabel: adCta,
                    targetUrl: adUrl,
                    budget: Number(adBudget) || 0,
                  },
                  actorContext
                );
                setSponsorName('');
                setAdTitle('');
                setAdBody('');
                await loadAdminData();
              } catch (err) {
                setError(err instanceof Error ? err.message : t('errorGeneric'));
              } finally {
                setBusyAction(false);
              }
            }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-3"
          >
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-violet-600" />
              <span>{t('createAd')}</span>
            </h2>
            <input
              type="text"
              required
              value={sponsorName}
              onChange={(e) => setSponsorName(e.target.value)}
              placeholder="Sponsor Name"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
            <input
              type="text"
              required
              value={adTitle}
              onChange={(e) => setAdTitle(e.target.value)}
              placeholder="Campaign Headline"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
            <textarea
              rows={2}
              required
              value={adBody}
              onChange={(e) => setAdBody(e.target.value)}
              placeholder="Campaign Copy"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={adCta}
                onChange={(e) => setAdCta(e.target.value)}
                placeholder="CTA Label"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <input
                type="number"
                value={adBudget}
                onChange={(e) => setAdBudget(e.target.value)}
                placeholder="Budget USD"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              />
            </div>
            <input
              type="url"
              value={adUrl}
              onChange={(e) => setAdUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
            />
            <button
              type="submit"
              disabled={busyAction}
              className="w-full py-2.5 rounded-xl bg-violet-600 text-white text-xs font-semibold disabled:opacity-60 min-h-[40px]"
            >
              {busyAction ? t('loading') : t('createAd')}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-3">
            <h2 className="font-display text-sm font-bold">
              Campaigns & Performance Analytics
            </h2>
            {ads.map((ad) => {
              const impr = ad.impressions || 0;
              const clicks = ad.clicks || 0;
              const ctr = impr > 0 ? ((clicks / impr) * 100).toFixed(2) : '0.00';
              return (
                <div
                  key={ad.id}
                  className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {ad.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {ad.sponsorName} · {ad.status} · ${ad.budget || 0}
                    </p>
                    <p className="text-[11px] font-mono text-violet-600 dark:text-cyan-400 mt-0.5 tabular-nums">
                      {impr} impr · {clicks} clicks · {ctr}% CTR
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={async () => {
                      if (busyAction) return;
                      setBusyAction(true);
                      setError('');
                      try {
                        await adminToggleAdStatus(
                          ad.id,
                          ad.status === 'active' ? 'paused' : 'active',
                          actorContext
                        );
                        await loadAdminData();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : t('errorGeneric'));
                      } finally {
                        setBusyAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-60 shrink-0"
                  >
                    {ad.status === 'active' ? 'Pause' : 'Activate'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PLATFORM SETTINGS */}
      {tab === 'settings' && hasPermission('manage_settings') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-4 max-w-lg">
          <h2 className="font-display text-sm font-bold flex items-center gap-2">
            <Settings className="w-4 h-4 text-violet-600" />
            <span>{t('adminSettings')}</span>
          </h2>
          <label className="flex items-center justify-between text-sm">
            <span>{t('maintenanceMode')}</span>
            <input
              type="checkbox"
              checked={maintenanceMode}
              onChange={() => setMaintenanceMode((v) => !v)}
            />
          </label>
          <label className="flex items-center justify-between text-sm">
            <span>{t('allowRegistrations')}</span>
            <input
              type="checkbox"
              checked={allowRegistrations}
              onChange={() => setAllowRegistrations((v) => !v)}
            />
          </label>
          <label className="flex items-center justify-between text-sm">
            <span>{t('monetizationEnabled')}</span>
            <input
              type="checkbox"
              checked={monetizationEnabled}
              onChange={() => setMonetizationEnabled((v) => !v)}
            />
          </label>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Featured Hashtags (comma separated)
            </label>
            <input
              type="text"
              value={featuredHashtagsInput}
              onChange={(e) => setFeaturedHashtagsInput(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
            />
          </div>
          {settingsSaved && (
            <p className="text-xs text-emerald-600">Platform settings saved and logged.</p>
          )}
          <button
            type="button"
            disabled={busyAction}
            onClick={async () => {
              if (!profile || busyAction) return;
              setBusyAction(true);
              setError('');
              try {
                const tags = featuredHashtagsInput
                  .split(',')
                  .map((s) => s.trim().replace(/^#/, ''))
                  .filter(Boolean)
                  .slice(0, 20);
                await adminSaveAppSettings(
                  {
                    maintenanceMode,
                    allowRegistrations,
                    monetizationEnabled,
                    featuredHashtags: tags,
                  },
                  profile.uid,
                  actorContext
                );
                setSettingsSaved(true);
                setTimeout(() => setSettingsSaved(false), 2500);
                await loadAdminData();
              } catch (err) {
                setError(err instanceof Error ? err.message : t('errorGeneric'));
              } finally {
                setBusyAction(false);
              }
            }}
            className="px-5 py-2.5 rounded-xl bg-violet-600 text-white text-xs font-semibold disabled:opacity-60 min-h-[40px]"
          >
            {busyAction ? t('loading') : t('save')}
          </button>
        </div>
      )}

      {/* IMMUTABLE AUDIT LOGS */}
      {tab === 'audit_logs' && hasPermission('view_audit_logs') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] divide-y divide-slate-100 dark:divide-slate-800">
          {auditLogs.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No audit log entries yet.</p>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <History className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {log.action}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-mono uppercase text-slate-600 dark:text-slate-300">
                      {log.actorRole}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{log.summary}</p>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                    By {log.actorName} ({log.actorId}) · {log.targetType}: {log.targetId}
                  </p>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {formatRelativeTime(log.createdAt, language)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* SUPER ADMIN ROLE & PERMISSION MANAGER */}
      {tab === 'roles' && isSuperAdmin && (
        <div className="grid lg:grid-cols-2 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!actorContext || !roleTargetUid) return;
              const targetUser = users.find((u) => u.uid === roleTargetUid);
              if (!targetUser) return;
              setBusyAction(true);
              setError('');
              try {
                await superAdminGrantOrUpdateRole({
                  targetUser,
                  role: selectedRole,
                  permissions: selectedPerms,
                  actor: actorContext,
                });
                setRoleTargetUid('');
                await loadAdminData();
              } catch (err) {
                setError(err instanceof Error ? err.message : t('errorGeneric'));
              } finally {
                setBusyAction(false);
              }
            }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-4"
          >
            <h2 className="font-display text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <KeyRound className="w-4 h-4 text-amber-500" />
              <span>Assign Admin or Moderator Permissions</span>
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Select User Account
              </label>
              <select
                required
                value={roleTargetUid}
                onChange={(e) => setRoleTargetUid(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              >
                <option value="">Choose a user...</option>
                {users
                  .filter((u) => u.uid !== profile?.uid)
                  .map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} (@{u.username})
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['moderator', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setSelectedRole(r);
                    if (r === 'admin') {
                      setSelectedPerms([
                        'manage_users',
                        'moderate_reports',
                        'manage_content',
                        'review_verifications',
                        'review_appeals',
                        'view_audit_logs',
                      ]);
                    } else {
                      setSelectedPerms(['moderate_reports', 'manage_content']);
                    }
                  }}
                  className={`py-2 rounded-xl text-xs font-semibold border capitalize ${
                    selectedRole === r
                      ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-cyan-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Scoped Permissions
              </p>
              {ALL_ADMIN_PERMISSIONS.map((perm) => (
                <label
                  key={perm}
                  className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 cursor-pointer py-1"
                >
                  <span>{PERMISSION_LABELS[perm]}</span>
                  <input
                    type="checkbox"
                    checked={selectedPerms.includes(perm)}
                    onChange={() =>
                      setSelectedPerms((prev) =>
                        prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
                      )
                    }
                    className="w-4 h-4 accent-violet-600"
                  />
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={busyAction || !roleTargetUid}
              className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold min-h-[40px]"
            >
              Grant / Update Staff Role
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5 space-y-3">
            <h2 className="font-display text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              <span>Active Authority & Staff ({staffRoles.length})</span>
            </h2>
            {staffRoles.map((staff) => {
              const isRoot = staff.role === 'super_admin' || staff.uid === systemAuthority?.superAdminUid;
              return (
                <div
                  key={staff.uid}
                  className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {staff.displayName || staff.uid}{' '}
                        {staff.username ? `(@${staff.username})` : ''}
                      </p>
                      <p className="text-[11px] font-mono text-amber-600 uppercase font-semibold">
                        {staff.role.replace('_', ' ')}
                      </p>
                    </div>
                    {!isRoot && actorContext && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={async () => {
                          if (busyAction) return;
                          setBusyAction(true);
                          setError('');
                          try {
                            await superAdminRevokeRole(
                              staff.uid,
                              staff.username || staff.uid,
                              actorContext
                            );
                            await loadAdminData();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : t('errorGeneric'));
                          } finally {
                            setBusyAction(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-xs font-medium disabled:opacity-60"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span>Revoke</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Permissions:{' '}
                    {isRoot ? 'All Platform Authority (Immutable Root)' : staff.permissions.join(', ')}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
