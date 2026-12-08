import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Compass,
  Film,
  Home,
  MessageSquare,
  Moon,
  PlusSquare,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Sun,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { VybeLogo } from './components/VybeLogo';
import { UserAvatar } from './components/MediaImage';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { OnboardingScreens, SplashScreen } from './components/SplashAndOnboarding';
import { AuthScreens, type AuthScreenMode } from './components/AuthScreens';
import {
  ExploreView,
  GlobalSearchView,
  HomeFeedView,
} from './components/FeedAndExplore';
import { ShortVideosView } from './components/ShortVideosView';
import { CreatePostModal } from './components/CreatePostModal';
import { CommunitiesView, CommunityDetailsView } from './components/CommunitiesViews';
import { MessagesView } from './components/MessagesView';
import { NotificationsView } from './components/NotificationsView';
import { WebNotificationOptIn } from './components/WebNotificationOptIn';
import { PostCard } from './components/PostCard';
import {
  EditProfileView,
  FollowersFollowingView,
  UserProfileView,
} from './components/ProfileViews';
import { MarketplaceView, ProductDetailsView } from './components/MarketplaceViews';
import {
  BlockedUsersView,
  HelpSupportView,
  PrivacySettingsView,
  ReportContentModal,
  SettingsView,
} from './components/SettingsAndSafetyViews';
import { AdminDashboard } from './components/AdminDashboard';
import { LegalPage } from './components/LegalPages';
import {
  fetchMyAppeals,
  fetchUsersByIds,
  filterNotificationsByPrefs,
  getFollowingIds,
  getPostById,
  getUserByUsername,
  getUserPublic,
  getCommunityById,
  listActiveAds,
  startOrOpenConversation,
  submitContentAppeal,
  subscribeActiveUsers,
  subscribeCommunities,
  subscribeMarketplaceProducts,
  subscribeNotifications,
  subscribePublicPosts,
  toggleFollowUser,
  updateUserPrivateSettings,
} from './services/vybeData';
import type {
  Advertisement,
  Community,
  ContentAppeal,
  MarketplaceProduct,
  NotificationItem,
  Post,
  ScreenRoute,
  UserPublic,
} from './types/vybe';

const routeFromPath = (pathname: string): ScreenRoute => {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/' || path === '/feed') return 'feed';
  if (path === '/explore') return 'explore';
  if (path === '/videos') return 'short_videos';
  if (path === '/communities') return 'communities';
  if (path === '/messages') return 'messages';
  if (path === '/notifications') return 'notifications';
  if (path === '/marketplace') return 'marketplace';
  if (path === '/search') return 'search';
  if (path === '/settings') return 'settings';
  if (path === '/settings/privacy') return 'privacy_settings';
  if (path === '/settings/blocked') return 'blocked_users';
  if (path === '/settings/profile') return 'edit_profile';
  if (path === '/help') return 'help_support';
  if (path === '/admin') return 'admin_dashboard';
  if (path === '/creator-studio') return 'creator_studio';
  if (path === '/followers') return 'followers_following';
  if (/^\/product\/[^/]+$/.test(path)) return 'product_details';
  if (/^\/community\/[^/]+$/.test(path)) return 'community_details';
  if (path === '/terms') return 'terms';
  if (path === '/privacy') return 'privacy';
  if (/^\/post\/[^/]+$/.test(path)) return 'post_details';
  if (/^\/u\/[^/]+$/.test(path)) return 'profile';
  return 'not_found';
};
const VybeShell: React.FC = () => {
  const {
    firebaseUser,
    profile,
    privateData,
    isAdmin,
    isAuthReady,
    resendVerificationEmail,
    refreshVerification,
    logout,
  } = useAuth();
  const { t, language, setLanguage, isRTL } = useLanguage();
  useEffect(() => { document.title = language === 'ar' ? 'VYBE — تواصل. أبدع. اكتشف.' : 'VYBE — Connect. Create. Discover.'; }, [language]);
  const { resolvedTheme, setTheme } = useTheme();

  const [splashDone, setSplashDone] = useState(false);
  const [onboarded, setOnboarded] = useState(
    () => localStorage.getItem('vybe_onboarded') === 'true'
  );
  const [authMode, setAuthMode] = useState<AuthScreenMode>('login');
  const [route, setRoute] = useState<ScreenRoute>(() => routeFromPath(window.location.pathname));
  useEffect(() => { if (isAuthReady && !firebaseUser && route !== 'terms' && route !== 'privacy') { if (window.location.pathname !== '/') window.history.replaceState({}, '', '/'); if (route !== 'feed') setRoute('feed'); } }, [isAuthReady, firebaseUser, route]);

  // Shared live datasets
  const [posts, setPosts] = useState<Post[]>([]);
  const [users, setUsers] = useState<UserPublic[]>([]);
  const [hydratedUsersMap, setHydratedUsersMap] = useState<Record<string, UserPublic>>({});
  const [communities, setCommunities] = useState<Community[]>([]);
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsReady, setNotificationsReady] = useState(false);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);

  // View parameters & modals
  const [selectedProfileUid, setSelectedProfileUid] = useState<string>('');
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [postLoading, setPostLoading] = useState(false);
  const [postNotFoundError, setPostNotFoundError] = useState(false);
  const [followListTab, setFollowListTab] = useState<'followers' | 'following'>('followers');
  const [selectedCommunity, setSelectedCommunity] = useState<Community | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<MarketplaceProduct | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [conversationLaunchNonce, setConversationLaunchNonce] = useState(0);
  const [searchInitialQuery, setSearchInitialQuery] = useState('');
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [createPostDefaultComm, setCreatePostDefaultComm] = useState<string | undefined>(undefined);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: 'post' | 'user' | 'product' | 'community';
    id: string;
  } | null>(null);
  const [verificationMsg, setVerificationMsg] = useState('');
  const pendingFollowUidsRef = useRef<Set<string>>(new Set());
  const hydratingUidsRef = useRef<Set<string>>(new Set());
  const attemptedHydrateRef = useRef<Set<string>>(new Set());
  const previousRouteRef = useRef<ScreenRoute>('feed');
  const deepLinkHandledRef = useRef(false);
  const seenNotificationIdsRef = useRef<Set<string> | null>(null);

  const [myAppeals, setMyAppeals] = useState<ContentAppeal[]>([]);
  const [appealReason, setAppealReason] = useState('');
  const [appealDetails, setAppealDetails] = useState('');
  const [appealBusy, setAppealBusy] = useState(false);
  const [appealNotice, setAppealNotice] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSplashDone(true), 650);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (route === 'product_details' && parts[0] === 'product' && parts[1] && products.length) {
      setSelectedProduct(products.find((entry) => entry.id === decodeURIComponent(parts[1])) || null);
    }
    if (route === 'community_details' && parts[0] === 'community' && parts[1] && communities.length) {
      setSelectedCommunity(communities.find((entry) => entry.id === decodeURIComponent(parts[1])) || null);
    }
  }, [route, products, communities]);
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      const nextRoute = routeFromPath(path);
      setRoute(nextRoute);
      const parts = path.split('/').filter(Boolean);
      if (parts[0] === 'post' && parts[1]) {
        setPostLoading(true);
        getPostById(decodeURIComponent(parts[1])).then((post) => { setSelectedPost(post); setPostNotFoundError(!post); }).catch(() => setPostNotFoundError(true)).finally(() => setPostLoading(false));
      } else if (parts[0] === 'product' && parts[1]) {
        const item = products.find((entry) => entry.id === decodeURIComponent(parts[1]));
        setSelectedProduct(item || null);
      } else if (parts[0] === 'community' && parts[1]) {
        const item = communities.find((entry) => entry.id === decodeURIComponent(parts[1]));
        setSelectedCommunity(item || null);
      } else if (parts[0] === 'u' && parts[1]) {
        getUserByUsername(decodeURIComponent(parts[1])).then((user) => setSelectedProfileUid(user?.uid || 'not_found_' + parts[1])).catch(() => setSelectedProfileUid('not_found_' + parts[1]));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [products, communities]);
  useEffect(() => {
    seenNotificationIdsRef.current = null;
    setNotificationsReady(false);
    if (!firebaseUser || !profile) return;
    const unsubPosts = subscribePublicPosts(setPosts);
    const unsubUsers = subscribeActiveUsers(setUsers, 100);
    const unsubComms = subscribeCommunities(setCommunities);
    const unsubProducts = subscribeMarketplaceProducts(setProducts);
    const unsubNotifs = subscribeNotifications(profile.uid, (items) => {
      setNotifications(items);
      setNotificationsReady(true);
    });

    listActiveAds().then(setAds).catch(() => {});
    getFollowingIds(profile.uid).then(setFollowingIds).catch(() => {});
    if (profile.isSuspended) {
      fetchMyAppeals(profile.uid).then(setMyAppeals).catch(() => {});
    }

    return () => {
      unsubPosts();
      unsubUsers();
      unsubComms();
      unsubProducts();
      unsubNotifs();
    };
  }, [firebaseUser?.uid, profile?.uid, profile?.isSuspended]);

  // Browser notifications for new VYBE activity while this web app is running.
  // Background delivery while the site is fully closed requires Firebase Web Push setup.
  useEffect(() => {
    if (!notificationsReady) return;
    const currentIds = new Set(notifications.map((item) => item.id));
    if (seenNotificationIdsRef.current === null) {
      seenNotificationIdsRef.current = currentIds;
      return;
    }
    const previousIds = seenNotificationIdsRef.current;
    const added = notifications.filter((item) => !previousIds.has(item.id) && !item.read);
    seenNotificationIdsRef.current = currentIds;
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
    added.slice(0, 3).forEach((item) => {
      try {
        const notice = new Notification('VYBE', {
          body: item.message,
          icon: '/pwa-192x192.png',
          tag: `vybe-${item.id}`,
        });
        notice.onclick = () => {
          window.focus();
          notice.close();
        };
      } catch {
        // Browser notification failures must never interrupt the social app.
      }
    });
  }, [notifications, notificationsReady]);

  const usersMap = useMemo(() => {
    const map: Record<string, UserPublic> = { ...hydratedUsersMap };
    users.forEach((u) => {
      map[u.uid] = u;
    });
    if (profile) {
      map[profile.uid] = profile;
    }
    return map;
  }, [hydratedUsersMap, users, profile]);

  const usersMapRef = useRef(usersMap);

  useEffect(() => {
    let nextPath: string | undefined;
    if (route === 'post_details' && selectedPost?.id) nextPath = '/post/' + encodeURIComponent(selectedPost.id);
    else if (route === 'product_details' && selectedProduct?.id) nextPath = '/product/' + encodeURIComponent(selectedProduct.id);
    else if (route === 'community_details' && selectedCommunity?.id) nextPath = '/community/' + encodeURIComponent(selectedCommunity.id);
    else if (route === 'profile' && selectedProfileUid) nextPath = '/u/' + encodeURIComponent(usersMap[selectedProfileUid]?.username || selectedProfileUid);
    else {
      const paths: Partial<Record<ScreenRoute, string>> = { feed: '/feed', explore: '/explore', short_videos: '/videos', communities: '/communities', messages: '/messages', notifications: '/notifications', marketplace: '/marketplace', search: '/search', settings: '/settings', privacy_settings: '/settings/privacy', blocked_users: '/settings/blocked', edit_profile: '/settings/profile', help_support: '/help', admin_dashboard: '/admin', creator_studio: '/creator-studio', followers_following: '/followers', terms: '/terms', privacy: '/privacy' };
      nextPath = paths[route];
    }
    if (nextPath && window.location.pathname !== nextPath) window.history.pushState({}, '', nextPath);
  }, [route, selectedPost?.id, selectedProduct?.id, selectedCommunity?.id, selectedProfileUid, usersMap]);
  usersMapRef.current = usersMap;

  const requestHydrateUsers = useCallback(
    (uids: string[]) => {
      if (!firebaseUser) return;
      const missing = Array.from(
        new Set(
          uids.filter(
            (id) =>
              typeof id === 'string' &&
              id.trim().length > 0 &&
              !usersMapRef.current[id] &&
              !hydratingUidsRef.current.has(id) &&
              !attemptedHydrateRef.current.has(id)
          )
        )
      );
      if (missing.length === 0) return;

      missing.forEach((id) => {
        hydratingUidsRef.current.add(id);
        attemptedHydrateRef.current.add(id);
      });

      fetchUsersByIds(missing)
        .then((fetched) => {
          if (fetched.length > 0) {
            setHydratedUsersMap((prev) => {
              const next = { ...prev };
              fetched.forEach((u) => {
                next[u.uid] = u;
              });
              return next;
            });
          }
        })
        .catch(() => {})
        .finally(() => {
          missing.forEach((id) => hydratingUidsRef.current.delete(id));
        });
    },
    [firebaseUser?.uid]
  );

  useEffect(() => {
    if (!firebaseUser || !profile) return;
    const referencedUids: string[] = [];
    posts.forEach((p) => referencedUids.push(p.authorId));
    notifications.forEach((n) => referencedUids.push(n.actorId));
    products.forEach((pr) => referencedUids.push(pr.sellerId));
    followingIds.forEach((id) => referencedUids.push(id));
    if (selectedProfileUid) referencedUids.push(selectedProfileUid);
    if (selectedPost) referencedUids.push(selectedPost.authorId);
    requestHydrateUsers(referencedUids);
  }, [
    firebaseUser,
    profile,
    posts,
    notifications,
    products,
    followingIds,
    selectedProfileUid,
    selectedPost,
    requestHydrateUsers,
  ]);

  useEffect(() => {
    if (!firebaseUser || !profile || deepLinkHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    const postParam = params.get('post')?.trim() || (pathParts[0] === 'post' ? pathParts[1] : '');
    const uidParam = params.get('uid')?.trim();
    const usernameParam = params.get('u')?.trim() || (pathParts[0] === 'u' ? pathParts[1] : '');
    const communityParam = pathParts[0] === 'community' ? pathParts[1] : '';
    if (!postParam && !uidParam && !usernameParam && !communityParam) return;

    deepLinkHandledRef.current = true;
    if (postParam) {
      previousRouteRef.current = 'feed';
      setSelectedPost(null);
      setPostNotFoundError(false);
      setPostLoading(true);
      setRoute('post_details');
      getPostById(postParam)
        .then((found) => {
          if (found) {
            setSelectedPost(found);
            requestHydrateUsers([found.authorId]);
          } else {
            setPostNotFoundError(true);
          }
        })
        .catch(() => {
          setPostNotFoundError(true);
        })
        .finally(() => {
          setPostLoading(false);
        });
    } else if (communityParam) {
      const id = decodeURIComponent(communityParam);
      const cached = communities.find((entry) => entry.id === id);
      setRoute('community_details');
      if (cached) setSelectedCommunity(cached);
      else getCommunityById(id).then(setSelectedCommunity).catch(() => setSelectedCommunity(null));
    } else if (uidParam) {
      setSelectedProfileUid(uidParam);
      setRoute('profile');
    } else if (usernameParam) {
      getUserByUsername(usernameParam)
        .then((found) => {
          setSelectedProfileUid(found ? found.uid : `not_found_${usernameParam}`);
          setRoute('profile');
        })
        .catch(() => {});
    }
  }, [firebaseUser, profile, requestHydrateUsers, communities]);

  if (!splashDone || !isAuthReady) {
    return <SplashScreen />;
  }

  if (route === 'not_found') {
    return <div className="min-h-screen bg-slate-50 dark:bg-[#070B19] flex items-center justify-center p-6"><div className="max-w-md text-center space-y-3"><h1 className="font-display text-2xl font-bold">{language === 'ar' ? 'الصفحة غير موجودة' : 'Page not found'}</h1><p className="text-sm text-slate-500">{language === 'ar' ? 'الرابط الذي فتحته غير متاح.' : 'The page you opened is unavailable.'}</p><button type="button" onClick={() => { window.history.pushState({}, '', '/feed'); setRoute('feed'); }} className="px-4 py-2 rounded-xl bg-violet-600 text-white text-sm">{t('navHome')}</button></div></div>;
  }

  if (route === 'terms' || route === 'privacy') {
    return <div className="min-h-screen bg-slate-50 dark:bg-[#070B19] p-4 sm:p-8"><LegalPage kind={route} onBack={() => setRoute('feed')} /></div>;
  }

  if (!firebaseUser || !profile) {
    if (!onboarded) {
      return (
        <OnboardingScreens
          onDone={() => {
            localStorage.setItem('vybe_onboarded', 'true');
            setOnboarded(true);
          }}
        />
      );
    }
    return <AuthScreens mode={authMode} onChangeMode={setAuthMode} />;
  }

  if (profile.isSuspended) {
    const hasPendingAppeal = myAppeals.some(
      (a) => a.targetType === 'account_suspension' && a.status === 'pending'
    );
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#070B19] p-6">
        <div className="max-w-lg w-full rounded-3xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-[#0D1426] p-6 space-y-4">
          <div className="text-center space-y-2">
            <h1 className="font-display text-xl font-bold text-rose-600">
              {t('suspendedAccount')}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Your VYBE account is currently suspended by moderation.
            </p>
            {profile.suspensionReason && (
              <p className="text-xs rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 p-3 text-rose-700 dark:text-rose-200">
                Reason: {profile.suspensionReason}
              </p>
            )}
          </div>

          {myAppeals.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-500">Recent Appeals</p>
              {myAppeals.slice(0, 3).map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs flex items-center justify-between gap-2"
                >
                  <span className="truncate text-slate-700 dark:text-slate-200">{a.reason}</span>
                  <span className="font-semibold uppercase text-amber-600 shrink-0">
                    {a.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          {!hasPendingAppeal && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (appealReason.trim().length < 5) return;
                setAppealBusy(true);
                setAppealNotice('');
                try {
                  await submitContentAppeal({
                    userId: profile.uid,
                    targetType: 'account_suspension',
                    targetId: profile.uid,
                    reason: appealReason,
                    details: appealDetails,
                  });
                  setAppealReason('');
                  setAppealDetails('');
                  setAppealNotice('Your appeal has been submitted for moderator review.');
                  const next = await fetchMyAppeals(profile.uid).catch(() => []);
                  setMyAppeals(next);
                } finally {
                  setAppealBusy(false);
                }
              }}
              className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800"
            >
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {t('submitAppealTitle')}
              </p>
              <input
                type="text"
                required
                minLength={5}
                maxLength={120}
                value={appealReason}
                onChange={(e) => setAppealReason(e.target.value)}
                placeholder="Appeal summary (e.g., Mistaken moderation flag)..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <textarea
                rows={2}
                maxLength={800}
                value={appealDetails}
                onChange={(e) => setAppealDetails(e.target.value)}
                placeholder="Additional context for the moderation team..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              {appealNotice && <p className="text-xs text-emerald-600">{appealNotice}</p>}
              <button
                type="submit"
                disabled={appealBusy}
                className="w-full py-2.5 rounded-xl bg-violet-600 text-white text-xs font-semibold"
              >
                {appealBusy ? t('loading') : t('submit')}
              </button>
            </form>
          )}

          <div className="text-center pt-1">
            <button
              type="button"
              onClick={logout}
              className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
            >
              {t('signOut')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const savedPostIds = privateData?.savedPostIds || [];
  const blockedUserIds = privateData?.blockedUserIds || [];
  const unreadNotifCount = filterNotificationsByPrefs(
    notifications,
    privateData?.notificationPrefs
  ).filter((n) => !n.read).length;

  const handleToggleFollow = async (targetUid: string) => {
    if (!targetUid || targetUid === profile.uid) return;
    if (pendingFollowUidsRef.current.has(targetUid)) return;
    pendingFollowUidsRef.current.add(targetUid);
    try {
      let target = users.find((u) => u.uid === targetUid) || null;
      if (!target) {
        target = await getUserPublic(targetUid).catch(() => null);
        if (!target) return;
        setUsers((prev) => (prev.some((u) => u.uid === target!.uid) ? prev : [...prev, target!]));
      }
      const isF = followingIds.includes(targetUid);
      const delta = isF ? -1 : 1;
      setFollowingIds((prev) =>
        isF ? prev.filter((id) => id !== targetUid) : [...prev, targetUid]
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === targetUid
            ? { ...u, followersCount: Math.max(0, (u.followersCount || 0) + delta) }
            : u
        )
      );
      try {
        await toggleFollowUser(profile, target, isF);
      } catch {
        getFollowingIds(profile.uid).then(setFollowingIds).catch(() => {});
        setUsers((prev) =>
          prev.map((u) =>
            u.uid === targetUid
              ? { ...u, followersCount: Math.max(0, (u.followersCount || 0) - delta) }
              : u
          )
        );
      }
    } finally {
      pendingFollowUidsRef.current.delete(targetUid);
    }
  };

  const handleToggleSave = async (postId: string) => {
    const next = savedPostIds.includes(postId)
      ? savedPostIds.filter((id) => id !== postId)
      : [...savedPostIds, postId];
    await updateUserPrivateSettings(profile.uid, { savedPostIds: next }).catch(() => {});
  };

  const handleToggleBlock = async (uid: string) => {
    const next = blockedUserIds.includes(uid)
      ? blockedUserIds.filter((id) => id !== uid)
      : [...blockedUserIds, uid];
    await updateUserPrivateSettings(profile.uid, { blockedUserIds: next }).catch(() => {});
  };

  const openProfile = (uid: string) => {
    setSelectedProfileUid(uid);
    setRoute('profile');
  };

  const openPost = (post: Post) => {
    if (route !== 'post_details') {
      previousRouteRef.current = route;
    }
    setSelectedPost(post);
    setPostNotFoundError(false);
    setPostLoading(false);
    requestHydrateUsers([post.authorId]);
    setRoute('post_details');
  };

  const openMessageWithUser = async (target: UserPublic) => {
    if (!target?.uid || target.uid === profile.uid) {
      throw new Error(t('messageStartError'));
    }
    try {
      const convId = await startOrOpenConversation(profile, target);
      setActiveConversationId(convId);
      setConversationLaunchNonce((n) => n + 1);
      setRoute('messages');
    } catch (err) {
      let friendly = t('messageStartError');
      if (err instanceof Error && err.message) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          friendly = parsed.error || err.message;
        } catch {
          friendly = err.message;
        }
      }
      throw new Error(friendly);
    }
  };

  const liveSelectedPost = selectedPost
    ? posts.find((p) => p.id === selectedPost.id) || selectedPost
    : null;
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const navItems: Array<{ id: ScreenRoute; label: string; icon: React.FC<{ className?: string }>; badge?: number }> = [
    { id: 'feed', label: t('navHome'), icon: Home },
    { id: 'explore', label: t('navExplore'), icon: Compass },
    { id: 'short_videos', label: t('navVideos'), icon: Film },
    { id: 'communities', label: t('navCommunities'), icon: Users },
    { id: 'messages', label: t('navMessages'), icon: MessageSquare },
    { id: 'notifications', label: t('navNotifications'), icon: Bell, badge: unreadNotifCount },
    { id: 'marketplace', label: t('navMarketplace'), icon: ShoppingBag },
    { id: 'search', label: t('navSearch'), icon: Search },
    { id: 'settings', label: t('navSettings'), icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#070B19] text-slate-900 dark:text-slate-100 pb-20 lg:pb-6">
      <OfflineIndicator />
      {profile && <WebNotificationOptIn userId={profile.uid} isArabic={language === 'ar'} />}

      {/* Mobile Compact Header (<= 52px) */}
      <header className="lg:hidden sticky top-0 z-30 h-13 bg-white/90 dark:bg-[#070B19]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 flex items-center justify-between gap-4">
        <button type="button" onClick={() => setRoute('feed')}>
          <VybeLogo size={28} />
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRoute('search')}
            aria-label={t('navSearch')}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRoute('notifications')}
            aria-label={t('navNotifications')}
            className="relative w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifCount > 0 && (
              <span className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-violet-600" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setRoute('messages')}
            aria-label={t('navMessages')}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300"
          >
            <MessageSquare className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRoute('settings')}
            aria-label={t('navSettings')}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Email Verification Notice (for Email/Password accounts) */}
      {(!firebaseUser.emailVerified || verificationMsg) && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 px-4 py-2.5">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
            <span>{verificationMsg || t('verifyEmailBanner')}</span>
            {!firebaseUser.emailVerified && <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  setVerificationMsg('');
                  try { await resendVerificationEmail(); setVerificationMsg(t('verificationSent')); }
                  catch (err) { console.error('Verification email resend failed:', err); setVerificationMsg(t('verificationActionError')); }
                }}
                className="px-3 py-1 rounded-lg bg-amber-600 text-white font-medium"
              >
                {t('resendVerification')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  setVerificationMsg('');
                  try { const verified = await refreshVerification(); setVerificationMsg(verified ? t('verificationRefreshSuccess') : t('verificationRefreshPending')); }
                  catch (err) { console.error('Verification status refresh failed:', err); setVerificationMsg(t('verificationActionError')); }
                }}
                className="px-3 py-1 rounded-lg border border-amber-400 font-medium"
              >
                {t('refreshStatus')}
              </button>
            </div>}
          </div>
        </div>
      )}

      {/* Desktop 3-Column Workspace & Mobile Main Viewport */}
      <div className="max-w-7xl mx-auto px-4 lg:px-6 pt-4 lg:pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Navigation Sidebar (Desktop) */}
        <aside className="hidden lg:flex lg:col-span-3 flex-col justify-between sticky top-6 self-start h-[calc(100vh-3rem)]">
          <div className="space-y-4">
            <div className="px-2 flex items-center justify-between">
              <button type="button" onClick={() => setRoute('feed')}>
                <VybeLogo size={34} />
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
                  aria-label="Toggle theme"
                  className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {resolvedTheme === 'dark' ? (
                    <Sun className="w-4 h-4" />
                  ) : (
                    <Moon className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
                  className="px-2.5 h-9 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {language === 'en' ? 'AR' : 'EN'}
                </button>
              </div>
            </div>

            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRoute(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-gradient-to-r from-violet-600/12 to-blue-600/12 text-violet-700 dark:text-cyan-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge && item.badge > 0 ? (
                      <span className="px-2 py-0.5 rounded-full bg-violet-600 text-white text-[11px] font-bold tabular-nums">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setRoute('admin_dashboard')}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    route === 'admin_dashboard'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'
                  }`}
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>{t('navAdmin')}</span>
                </button>
              )}
            </nav>

            <button
              type="button"
              onClick={() => {
                setEditingPost(null);
                setCreatePostDefaultComm(undefined);
                setCreatePostOpen(true);
              }}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 text-white text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity min-h-[44px]"
            >
              {t('createPost')}
            </button>
          </div>

          <div className="space-y-3">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => openProfile(profile.uid)}
              className="w-full p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] flex items-center gap-3 text-start hover:border-violet-400 transition-colors"
            >
              <UserAvatar src={profile.photoURL} name={profile.displayName} sizeClass="w-10 h-10" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {profile.displayName}
                </p>
                <p className="text-xs text-slate-500 truncate" dir="ltr">@<span dir="ltr">{String(profile.username || '').replace(/^@+/, '')}</span></p>
              </div>
            </button>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className={route === 'admin_dashboard' ? 'lg:col-span-9' : 'lg:col-span-6'}>
          {route === 'feed' && (
            <HomeFeedView
              posts={posts}
              users={users}
              usersMap={usersMap}
              ads={ads}
              followingIds={followingIds}
              savedPostIds={savedPostIds}
              blockedUserIds={blockedUserIds}
              onNeedUsers={requestHydrateUsers}
              onToggleFollow={handleToggleFollow}
              onToggleSave={handleToggleSave}
              onOpenProfile={openProfile}
              onOpenCreatePost={() => {
                setEditingPost(null);
                setCreatePostDefaultComm(undefined);
                setCreatePostOpen(true);
              }}
              onEditPost={(p) => {
                setEditingPost(p);
                setCreatePostOpen(true);
              }}
              onReportPost={(id) => setReportTarget({ type: 'post', id })}
              onSelectHashtag={(tag) => {
                setSearchInitialQuery(`#${tag}`);
                setRoute('search');
              }}
            />
          )}

          {route === 'explore' && (
            <ExploreView
              posts={posts}
              users={users}
              usersMap={usersMap}
              communities={communities}
              followingIds={followingIds}
              blockedUserIds={blockedUserIds}
              onToggleFollow={handleToggleFollow}
              onOpenProfile={openProfile}
              onOpenPost={openPost}
              onOpenCommunity={(c) => {
                setSelectedCommunity(c);
                setRoute('community_details');
              }}
              onSelectHashtag={(tag) => {
                setSearchInitialQuery(`#${tag}`);
                setRoute('search');
              }}
            />
          )}

          {route === 'short_videos' && (
            <ShortVideosView
              posts={posts}
              usersMap={usersMap}
              isAdmin={isAdmin}
              onNeedUsers={requestHydrateUsers}
              onOpenProfile={openProfile}
              onOpenCreateVideo={() => {
                setEditingPost(null);
                setCreatePostOpen(true);
              }}
            />
          )}

          {route === 'communities' && (
            <CommunitiesView
              communities={communities}
              onSelectCommunity={(c) => {
                setSelectedCommunity(c);
                setRoute('community_details');
              }}
            />
          )}

          {route === 'community_details' && selectedCommunity && (
            <CommunityDetailsView
              community={selectedCommunity}
              posts={posts}
              usersMap={usersMap}
              followingIds={followingIds}
              savedPostIds={savedPostIds}
              onNeedUsers={requestHydrateUsers}
              onBack={() => setRoute('communities')}
              onOpenCreateCommunityPost={(cid) => {
                setEditingPost(null);
                setCreatePostDefaultComm(cid);
                setCreatePostOpen(true);
              }}
              onToggleFollow={handleToggleFollow}
              onToggleSave={handleToggleSave}
              onOpenProfile={openProfile}
              onEditPost={(p) => {
                setEditingPost(p);
                setCreatePostOpen(true);
              }}
              onReportPost={(id) => setReportTarget({ type: 'post', id })}
              onSelectHashtag={(tag) => {
                setSearchInitialQuery(`#${tag}`);
                setRoute('search');
              }}
            />
          )}

          {route === 'messages' && (
            <MessagesView
              users={users}
              usersMap={usersMap}
              initialConversationId={activeConversationId}
              initialConversationNonce={conversationLaunchNonce}
              blockedUserIds={blockedUserIds}
              onOpenProfile={openProfile}
              onBlockUser={handleToggleBlock}
              onReportUser={(id) => setReportTarget({ type: 'user', id })}
            />
          )}

          {route === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              usersMap={usersMap}
              onOpenProfile={openProfile}
            />
          )}

          {route === 'profile' && (
            <UserProfileView
              targetUid={selectedProfileUid || profile.uid}
              allPosts={posts}
              usersMap={usersMap}
              followingIds={followingIds}
              savedPostIds={savedPostIds}
              blockedUserIds={blockedUserIds}
              isAdmin={isAdmin}
              onNeedUsers={requestHydrateUsers}
              onToggleFollow={handleToggleFollow}
              onToggleSave={handleToggleSave}
              onEditProfile={() => setRoute('edit_profile')}
              onOpenFollowersFollowing={(uid, initialTab) => {
                setSelectedProfileUid(uid);
                setFollowListTab(initialTab);
                setRoute('followers_following');
              }}
              onMessageUser={openMessageWithUser}
              onBlockUser={handleToggleBlock}
              onReportUser={(id) => setReportTarget({ type: 'user', id })}
              onOpenProfile={openProfile}
              onEditPost={(p) => {
                setEditingPost(p);
                setCreatePostOpen(true);
              }}
              onReportPost={(id) => setReportTarget({ type: 'post', id })}
              onSelectHashtag={(tag) => {
                setSearchInitialQuery(`#${tag}`);
                setRoute('search');
              }}
            />
          )}

          {route === 'edit_profile' && (
            <EditProfileView onBack={() => setRoute('profile')} />
          )}

          {route === 'followers_following' && (
            <FollowersFollowingView
              targetUid={selectedProfileUid || profile.uid}
              initialTab={followListTab}
              users={users}
              myFollowingIds={followingIds}
              isAdmin={isAdmin}
              onToggleFollow={handleToggleFollow}
              onOpenProfile={openProfile}
              onBack={() => setRoute('profile')}
            />
          )}

          {route === 'marketplace' && (
            <MarketplaceView
              products={products}
              onSelectProduct={(pr) => {
                setSelectedProduct(pr);
                setRoute('product_details');
              }}
            />
          )}

          {route === 'product_details' && selectedProduct && (
            <ProductDetailsView
              product={selectedProduct}
              usersMap={usersMap}
              onBack={() => setRoute('marketplace')}
              onContactSeller={async (sellerId) => {
                const seller =
                  usersMap[sellerId] ||
                  users.find((u) => u.uid === sellerId) ||
                  (await getUserPublic(sellerId).catch(() => null));
                if (!seller) {
                  throw new Error(t('profileNotFound'));
                }
                await openMessageWithUser(seller);
              }}
              onOpenProfile={openProfile}
              onReportProduct={(id) => setReportTarget({ type: 'product', id })}
            />
          )}

          {route === 'search' && (
            <GlobalSearchView
              initialQuery={searchInitialQuery}
              posts={posts}
              users={users}
              usersMap={usersMap}
              communities={communities}
              products={products}
              onOpenProfile={openProfile}
              onOpenPost={openPost}
              onOpenCommunity={(c) => {
                setSelectedCommunity(c);
                setRoute('community_details');
              }}
              onOpenProduct={(pr) => {
                setSelectedProduct(pr);
                setRoute('product_details');
              }}
            />
          )}

          {route === 'post_details' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setRoute(previousRouteRef.current || 'feed')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-violet-600"
              >
                <BackIcon className="w-4 h-4" />
                <span>{t('back')}</span>
              </button>

              {postLoading ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center">
                  <p className="text-sm text-slate-500">{t('loading')}</p>
                </div>
              ) : postNotFoundError || !liveSelectedPost ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center">
                  <p className="text-sm text-slate-500">{t('postNotFound')}</p>
                </div>
              ) : (
                <PostCard
                  post={liveSelectedPost}
                  usersMap={usersMap}
                  isFollowingAuthor={followingIds.includes(liveSelectedPost.authorId)}
                  isSaved={savedPostIds.includes(liveSelectedPost.id)}
                  defaultCommentsOpen
                  onNeedUsers={requestHydrateUsers}
                  onToggleFollowAuthor={handleToggleFollow}
                  onToggleSave={handleToggleSave}
                  onOpenProfile={openProfile}
                  onSelectHashtag={(tag) => {
                    setSearchInitialQuery(`#${tag}`);
                    setRoute('search');
                  }}
                  onEditPost={(p) => {
                    setEditingPost(p);
                    setCreatePostOpen(true);
                  }}
                  onReportPost={(id) => setReportTarget({ type: 'post', id })}
                />
              )}
            </div>
          )}

          {route === 'settings' && <SettingsView onNavigate={setRoute} />}
          {route === 'terms' && <LegalPage kind="terms" onBack={() => setRoute('feed')} />}
          {route === 'privacy' && <LegalPage kind="privacy" onBack={() => setRoute('feed')} />}
          {route === 'not_found' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center space-y-3">
              <h1 className="font-display text-2xl font-bold">{language === 'ar' ? 'الصفحة غير موجودة' : 'Page not found'}</h1>
              <p className="text-sm text-slate-500">{language === 'ar' ? 'الرابط الذي فتحته غير متاح. يمكنك العودة إلى الصفحة الرئيسية.' : 'The page you opened is unavailable. You can return to the home feed.'}</p>
              <button type="button" onClick={() => setRoute('feed')} className="px-4 py-2 rounded-xl bg-violet-600 text-white text-sm">{t('navHome')}</button>
            </div>
          )}
          {route === 'privacy_settings' && (
            <PrivacySettingsView onBack={() => setRoute('settings')} />
          )}
          {route === 'help_support' && (
            <HelpSupportView onBack={() => setRoute('settings')} />
          )}
          {route === 'blocked_users' && (
            <BlockedUsersView
              blockedUserIds={blockedUserIds}
              users={users}
              usersMap={usersMap}
              onUnblock={handleToggleBlock}
              onBack={() => setRoute('settings')}
            />
          )}
          {route === 'creator_studio' && <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-8 text-center"><h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">{t('planCreatorStudio')}</h1><p className="mt-2 text-sm text-slate-500">{t('comingSoon')}</p></div>}
          {route === 'admin_dashboard' && (
            <AdminDashboard
              posts={posts}
              communities={communities}
              products={products}
            />
          )}
          <footer className="mt-8 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-4 text-xs text-slate-500">
            <a href="/terms" target="_blank" rel="noopener noreferrer" className="hover:text-violet-600">{t('termsOfService')}</a>
            <a href="/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-violet-600">{t('privacyPolicy')}</a>
          </footer>
        </main>

        {/* Right Discovery Rail (Desktop) */}
        {route !== 'admin_dashboard' && (
          <aside className="hidden lg:block lg:col-span-3 space-y-5 sticky top-6 self-start">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {t('recommendedAccounts')}
                </h2>
                <button
                  type="button"
                  onClick={() => setRoute('explore')}
                  className="text-xs font-medium text-violet-600 dark:text-cyan-400 hover:underline"
                >
                  {t('navExplore')}
                </button>
              </div>
              <div className="space-y-3">
                {users
                  .filter((u) => u.uid !== profile.uid && !blockedUserIds.includes(u.uid))
                  .slice(0, 4)
                  .map((u) => {
                    const isF = followingIds.includes(u.uid);
                    return (
                      <div key={u.uid} className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openProfile(u.uid)}
                          className="flex items-center gap-2.5 min-w-0 text-start"
                        >
                          <UserAvatar
                            src={u.photoURL}
                            name={u.displayName}
                            sizeClass="w-9 h-9"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {u.displayName}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate" dir="ltr">@<span dir="ltr">{String(u.username || '').replace(/^@+/, '')}</span></p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleFollow(u.uid)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 ${
                            isF
                              ? 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              : 'bg-violet-600 text-white'
                          }`}
                        >
                          {isF ? t('unfollow') : t('follow')}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Quick Shortcuts for Mobile-parity Discovery */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-4 space-y-2.5">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {t('popularCommunities')}
              </h2>
              {communities.slice(0, 3).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedCommunity(c);
                    setRoute('community_details');
                  }}
                  className="w-full flex items-center justify-between text-start py-1.5 hover:text-violet-600 dark:hover:text-cyan-400"
                >
                  <span className="text-xs font-medium truncate">{c.name}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {c.membersCount}
                  </span>
                </button>
              ))}
            </div>
          </aside>
        )}
      </div>

      {/* Mobile Bottom Tab Bar (5 Thumb-Zone Tabs) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white/95 dark:bg-[#070B19]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center">
        {(
          [
            ['feed', Home, t('navHome')],
            ['explore', Compass, t('navExplore')],
            ['create_post', PlusSquare, t('navCreate')],
            ['short_videos', Film, t('navVideos')],
            ['marketplace', ShoppingBag, t('navMarketplace')],
          ] as const
        ).map(([id, Icon, label]) => {
          const active = route === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === 'create_post') {
                  setEditingPost(null);
                  setCreatePostOpen(true);
                } else {
                  setRoute(id);
                }
              }}
              className={`flex flex-col items-center justify-center h-full min-h-[44px] ${
                active
                  ? 'text-violet-600 dark:text-cyan-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium mt-0.5 truncate max-w-[64px]">
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Floating quick access to Profile & Communities on mobile via top/drawer or profile tap */}
      <div className="lg:hidden fixed bottom-20 end-4 z-30 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => openProfile(profile.uid)}
          aria-label={t('navProfile')}
          className="w-11 h-11 rounded-full border-2 border-white dark:border-slate-800 shadow-lg overflow-hidden bg-violet-600 text-white flex items-center justify-center p-0"
        >
          {profile.photoURL ? (
            <UserAvatar src={profile.photoURL} name={profile.displayName} sizeClass="w-10 h-10" />
          ) : (
            <UserIcon className="w-5 h-5" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setRoute('communities')}
          aria-label={t('navCommunities')}
          className="w-11 h-11 rounded-full bg-slate-900 dark:bg-slate-800 text-white shadow-lg flex items-center justify-center"
        >
          <Users className="w-4 h-4" />
        </button>
      </div>

      {createPostOpen && (
        <CreatePostModal
          editingPost={editingPost}
          communities={communities}
          defaultCommunityId={createPostDefaultComm}
          onClose={() => {
            setCreatePostOpen(false);
            setEditingPost(null);
          }}
          onPublished={() => {}}
        />
      )}

      {reportTarget && (
        <ReportContentModal
          targetType={reportTarget.type}
          targetId={reportTarget.id}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <VybeShell />
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
