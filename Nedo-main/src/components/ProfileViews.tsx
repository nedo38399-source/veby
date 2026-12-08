import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  BarChart3,
  Camera,
  Check,
  Edit3,
  Flag,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  Share2,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  fetchUsersByIds,
  getFollowerIds,
  getFollowingIds,
  subscribeFollowerPostsForUser,
  subscribeUserPosts,
  subscribeUserPublic,
  updateUserPublicProfile,
  isUsernameAvailable,
} from '../services/vybeData';
import type { Post, UserPublic } from '../types/vybe';
import { compressImageFile, sanitizeMediaUrl } from '../utils/imageCompressor';
import {
  AmbientImageBackdrop,
  ImageLightboxModal,
  MediaImage,
  UserAvatar,
} from './MediaImage';
import { PostCard } from './PostCard';

interface UserProfileViewProps {
  targetUid: string;
  allPosts: Post[];
  usersMap?: Record<string, UserPublic>;
  followingIds: string[];
  savedPostIds: string[];
  blockedUserIds: string[];
  blockedMeIds?: string[];
  isAdmin?: boolean;
  onNeedUsers?: (uids: string[]) => void;
  onToggleFollow: (uid: string) => void;
  onToggleSave: (postId: string) => void;
  onEditProfile: () => void;
  onOpenFollowersFollowing: (uid: string, initialTab: 'followers' | 'following') => void;
  onMessageUser: (user: UserPublic) => Promise<void> | void;
  onBlockUser: (uid: string) => void;
  onReportUser: (uid: string) => void;
  onOpenProfile: (uid: string) => void;
  onEditPost: (post: Post) => void;
  onReportPost: (postId: string) => void;
  onSelectHashtag: (tag: string) => void;
}

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  targetUid,
  allPosts,
  usersMap,
  followingIds,
  savedPostIds,
  blockedUserIds,
  blockedMeIds = [],
  isAdmin = false,
  onNeedUsers,
  onToggleFollow,
  onToggleSave,
  onEditProfile,
  onOpenFollowersFollowing,
  onMessageUser,
  onBlockUser,
  onReportUser,
  onOpenProfile,
  onEditPost,
  onReportPost,
  onSelectHashtag,
}) => {
  const { profile } = useAuth();
  const { t } = useLanguage();
  const [user, setUser] = useState<UserPublic | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [followerPosts, setFollowerPosts] = useState<Post[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postsError, setPostsError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [tab, setTab] = useState<'posts' | 'media' | 'saved'>('posts');
  const [copied, setCopied] = useState(false);
  const [messagingBusy, setMessagingBusy] = useState(false);
  const [messageError, setMessageError] = useState('');
  const [lightboxImage, setLightboxImage] = useState<{ src: string; alt: string } | null>(null);
  const tRef = useRef(t);
  tRef.current = t;

  const isOwn = profile?.uid === targetUid;
  const isFollowingTarget = followingIds.includes(targetUid);
  const isBlockedByMe = !isOwn && blockedUserIds.includes(targetUid);
  const isBlockedByOther = !isOwn && blockedMeIds.includes(targetUid);
  const isAnyBlocked = isBlockedByMe || isBlockedByOther;

  useEffect(() => {
    setTab('posts');
    setMessagingBusy(false);
    setMessageError('');
  }, [targetUid]);

  useEffect(() => {
    if (isOwn && profile) {
      setUser(profile);
      setProfileLoading(false);
      setProfileError('');
    }
  }, [isOwn, profile]);

  useEffect(() => {
    if (isOwn && profile) {
      return;
    }
    setProfileLoading(true);
    setProfileError('');
    setUser(null);
    const unsub = subscribeUserPublic(
      targetUid,
      (u) => {
        setUser(u);
        setProfileLoading(false);
        setProfileError('');
      },
      (err) => {
        setProfileLoading(false);
        setProfileError(err instanceof Error ? err.message : tRef.current('profileLoadError'));
      }
    );
    return () => unsub();
  }, [targetUid, isOwn, profile?.uid, retryKey]);

  const canSubscribeTargetPosts = Boolean(
    !profileLoading &&
      user &&
      !isAnyBlocked &&
      (isOwn || isAdmin || !user.isPrivateAccount || isFollowingTarget)
  );

  useEffect(() => {
    if (profileLoading) {
      setPostsLoading(true);
      setPostsError('');
      return;
    }
    if (!canSubscribeTargetPosts) {
      setUserPosts([]);
      setFollowerPosts([]);
      setPostsLoading(false);
      setPostsError('');
      return;
    }
    setPostsLoading(true);
    setPostsError('');
    setUserPosts([]);
    const unsub = subscribeUserPosts(
      targetUid,
      { includeAll: isOwn || isAdmin },
      (list) => {
        setUserPosts(list);
        setPostsLoading(false);
        setPostsError('');
      },
      (err) => {
        setPostsLoading(false);
        setPostsError(err instanceof Error ? err.message : tRef.current('errorGeneric'));
      }
    );
    return () => unsub();
  }, [targetUid, isOwn, isAdmin, profileLoading, canSubscribeTargetPosts, retryKey]);

  useEffect(() => {
    if (
      profileLoading ||
      !user ||
      isOwn ||
      isAdmin ||
      !isFollowingTarget ||
      isAnyBlocked
    ) {
      setFollowerPosts([]);
      return;
    }
    const unsub = subscribeFollowerPostsForUser(
      targetUid,
      30,
      (list) => {
        setFollowerPosts(list);
      },
      () => {
        setFollowerPosts([]);
      }
    );
    return () => unsub();
  }, [targetUid, user?.uid, profileLoading, isOwn, isAdmin, isFollowingTarget, isAnyBlocked, retryKey]);

  const combinedUserPosts = useMemo(() => {
    const byId = new Map<string, Post>();
    userPosts.forEach((p) => byId.set(p.id, p));
    followerPosts.forEach((p) => byId.set(p.id, p));
    return Array.from(byId.values()).sort((a, b) => {
      const toMs = (ts: unknown): number => {
        if (!ts) return 0;
        if (typeof ts === 'number') return ts;
        if (ts instanceof Date) return ts.getTime();
        if (typeof ts === 'object') {
          const obj = ts as { toMillis?: () => number; seconds?: number };
          if (typeof obj.toMillis === 'function') return obj.toMillis();
          if (typeof obj.seconds === 'number') return obj.seconds * 1000;
        }
        return 0;
      };
      return toMs(b.createdAt) - toMs(a.createdAt);
    });
  }, [userPosts, followerPosts]);

  const creatorStats = useMemo(() => {
    const likes = combinedUserPosts.reduce((sum, p) => sum + (p.likesCount || 0), 0);
    const comments = combinedUserPosts.reduce((sum, p) => sum + (p.commentsCount || 0), 0);
    const shares = combinedUserPosts.reduce((sum, p) => sum + (p.sharesCount || 0), 0);
    const totalInteractions = likes + comments + shares;
    const avgPerPost =
      combinedUserPosts.length > 0 ? (totalInteractions / combinedUserPosts.length).toFixed(1) : '0.0';
    const topPost =
      combinedUserPosts.length > 0
        ? [...combinedUserPosts].sort(
            (a, b) =>
              (b.likesCount || 0) +
              (b.commentsCount || 0) * 2 +
              (b.sharesCount || 0) * 2 -
              ((a.likesCount || 0) + (a.commentsCount || 0) * 2 + (a.sharesCount || 0) * 2)
          )[0]
        : null;
    return { likes, comments, shares, totalInteractions, avgPerPost, topPost };
  }, [combinedUserPosts]);

  const savedPostsMerged = useMemo(() => {
    const byId = new Map<string, Post>();
    allPosts.forEach((p) => byId.set(p.id, p));
    combinedUserPosts.forEach((p) => byId.set(p.id, p));
    return Array.from(byId.values()).filter((p) => savedPostIds.includes(p.id));
  }, [allPosts, combinedUserPosts, savedPostIds]);

  if (profileLoading) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center">
        <p className="text-sm text-slate-500">{t('loading')}</p>
      </div>
    );
  }

  if (profileError) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center space-y-3">
        <p className="text-sm text-rose-600">{profileError}</p>
        <button
          type="button"
          onClick={() => setRetryKey((k) => k + 1)}
          className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold"
        >
          {t('retry')}
        </button>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center">
        <p className="text-sm text-slate-500">{t('profileNotFound')}</p>
      </div>
    );
  }

  const isFollowing = followingIds.includes(user.uid);
  const canViewFullProfile = !isAnyBlocked && (isOwn || isAdmin || !user.isPrivateAccount || isFollowing);

  const handleProfileFollowClick = () => {
    if (isAnyBlocked) return;
    if (!isOwn) {
      setUser((prev) =>
        prev
          ? {
              ...prev,
              followersCount: Math.max(0, (prev.followersCount || 0) + (isFollowing ? -1 : 1)),
            }
          : prev
      );
    }
    onToggleFollow(user.uid);
  };

  const shownPosts =
    tab === 'saved'
      ? savedPostsMerged
      : tab === 'media'
      ? combinedUserPosts.filter((p) => p.mediaUrls && p.mediaUrls.length > 0)
      : combinedUserPosts;

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] overflow-hidden">
        {/* Cover Photo (Ambient blur backdrop + full aspect object-contain foreground) */}
        <div className="relative w-full h-44 sm:h-60 bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 overflow-hidden">
          {sanitizeMediaUrl(user.coverURL) && (
            <button
              type="button"
              onClick={() =>
                setLightboxImage({
                  src: user.coverURL!,
                  alt: `${user.displayName} cover`,
                })
              }
              aria-label={t('viewFullImage')}
              className="relative w-full h-full flex items-center justify-center cursor-zoom-in"
            >
              <AmbientImageBackdrop
                src={user.coverURL}
                className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-60"
              />
              <MediaImage
                src={user.coverURL}
                alt={`${user.displayName} cover`}
                className="relative z-[1] w-full h-full object-contain"
              />
            </button>
          )}
        </div>

        <div className="px-5 pb-6">
          <div className="-mt-12 relative z-10 flex flex-wrap items-end justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                if (sanitizeMediaUrl(user.photoURL)) {
                  setLightboxImage({
                    src: user.photoURL!,
                    alt: user.displayName,
                  });
                }
              }}
              aria-label={sanitizeMediaUrl(user.photoURL) ? t('viewFullImage') : user.displayName}
              className={`rounded-full p-1 bg-white dark:bg-[#0D1426] shrink-0 block leading-none ${
                sanitizeMediaUrl(user.photoURL) ? 'cursor-zoom-in' : 'cursor-default'
              }`}
            >
              <UserAvatar src={user.photoURL} name={user.displayName} sizeClass="w-24 h-24" />
            </button>

            <div className="flex flex-wrap items-center gap-2 pt-3">
              {isOwn ? (
                <button
                  type="button"
                  onClick={onEditProfile}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{t('editProfile')}</span>
                </button>
              ) : (
                <>
                  {!isAnyBlocked && (
                    <button
                      type="button"
                      onClick={handleProfileFollowClick}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold min-h-[40px] ${
                        isFollowing
                          ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                          : 'bg-violet-600 text-white hover:bg-violet-700'
                      }`}
                    >
                      {isFollowing ? t('unfollow') : t('follow')}
                    </button>
                  )}
                  {!isAnyBlocked && (
                    <button
                      type="button"
                      disabled={messagingBusy}
                      onClick={async () => {
                        if (messagingBusy) return;
                        setMessagingBusy(true);
                        setMessageError('');
                        try {
                          await onMessageUser(user);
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
                          setMessageError(friendly);
                        } finally {
                          setMessagingBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 min-h-[40px]"
                    >
                      {messagingBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5" />
                      )}
                      <span>{messagingBusy ? t('openingChat') : t('navMessages')}</span>
                    </button>
                  )}
                  {isBlockedByMe ? (
                    <button
                      type="button"
                      onClick={() => onBlockUser(user.uid)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 min-h-[40px]"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>{t('unblockUser')}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onBlockUser(user.uid)}
                      title={t('blockUser')}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600 min-h-[40px]"
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onReportUser(user.uid)}
                    title={t('report')}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-600 min-h-[40px]"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(`${window.location.origin}/?u=${user.username}`);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  } catch {
                    // ignore
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[40px]"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{copied ? t('profileLinkCopied') : t('shareProfile')}</span>
              </button>
            </div>
          </div>

          {messageError && (
            <div className="mt-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2 flex items-center justify-between gap-3">
              <p className="text-xs text-rose-700 dark:text-rose-200">{messageError}</p>
              <button
                type="button"
                onClick={() => setMessageError('')}
                className="text-[11px] font-semibold text-rose-700 dark:text-rose-200 underline shrink-0"
              >
                {t('close')}
              </button>
            </div>
          )}

          <div className="mt-4">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {user.displayName}
              </h1>
              {user.isVerified && (
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-blue-600 text-white">
                  <Check className="w-3 h-3" />
                </span>
              )}
              {user.isPrivateAccount && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  title={t('privateAccountToggle')}
                >
                  <Lock className="w-3 h-3" />
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">@<span dir="ltr">{String(user.username || '').replace(/^@+/, '')}</span></p>
            {user.bio && (
              <p className="mt-2.5 text-sm text-slate-700 dark:text-slate-200 max-w-2xl">
                {user.bio}
              </p>
            )}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              {user.country && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {user.country}
                </span>
              )}
              {user.interests && user.interests.length > 0 && (
                <span>{user.interests.join(' · ')}</span>
              )}
            </div>

            {/* Stats */}
            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-6">
              <div>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums" dir="ltr">
                  {user.postsCount || combinedUserPosts.length}
                </span>{' '}
                <span className="text-xs text-slate-500">{t('posts')}</span>
              </div>
              <button
                type="button"
                onClick={() => onOpenFollowersFollowing(user.uid, 'followers')}
                className="hover:text-violet-600"
              >
                <span className="font-bold text-slate-900 dark:text-white tabular-nums" dir="ltr">
                  {user.followersCount || 0}
                </span>{' '}
                <span className="text-xs text-slate-500">{(user.followersCount || 0) === 1 ? t('followerSingular') : t('followers')}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenFollowersFollowing(user.uid, 'following')}
                className="hover:text-violet-600"
              >
                <span className="font-bold text-slate-900 dark:text-white tabular-nums" dir="ltr">
                  {user.followingCount || 0}
                </span>{' '}
                <span className="text-xs text-slate-500">{t('following')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Creator Engagement Statistics (own profile) */}
      {isOwn && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-violet-600 dark:text-cyan-400" />
              <span>{t('creatorStatsTitle')}</span>
            </h2>
            <span className="text-xs font-mono text-violet-600 dark:text-cyan-400 tabular-nums">
              <span dir="ltr">{creatorStats.avgPerPost}</span> {t('avgPerPost')}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              { label: t('likes'), val: creatorStats.likes },
              { label: t('comments'), val: creatorStats.comments },
              { label: t('shares'), val: creatorStats.shares },
              { label: t('posts'), val: combinedUserPosts.length },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-2.5"
              >
                <p className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                  {item.val}
                </p>
                <p className="text-[11px] text-slate-500 truncate">{item.label}</p>
              </div>
            ))}
          </div>
          {creatorStats.topPost && (
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Top post: “{creatorStats.topPost.content.slice(0, 80)}” (
              {creatorStats.topPost.likesCount} {t('likes')})
            </p>
          )}
        </div>
      )}

      {isAnyBlocked ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center space-y-3">
          <div className="w-11 h-11 mx-auto rounded-full bg-rose-50 dark:bg-rose-950/40 flex items-center justify-center text-rose-500">
            <Ban className="w-5 h-5" />
          </div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {t('blockedProfileTitle')}
          </h2>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">{t('blockedProfileDesc')}</p>
          {isBlockedByMe && (
            <button
              type="button"
              onClick={() => onBlockUser(user.uid)}
              className="px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              {t('unblockUser')}
            </button>
          )}
        </div>
      ) : !canViewFullProfile ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center space-y-2">
          <div className="w-11 h-11 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {t('privateAccountTitle')}
          </h2>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">{t('privateAccountDesc')}</p>
        </div>
      ) : (
        <>
          {/* Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
            {(
              [
                ['posts', t('posts')],
                ['media', t('media')],
                ...(isOwn ? [['saved', t('saved')]] : []),
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k as 'posts' | 'media' | 'saved')}
                className={`py-2 rounded-lg text-xs font-semibold ${
                  tab === k
                    ? 'bg-white dark:bg-slate-800 text-violet-600 dark:text-cyan-400'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {postsLoading ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center">
                <p className="text-sm text-slate-500">{t('loading')}</p>
              </div>
            ) : postsError ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center space-y-3">
                <p className="text-xs text-rose-600">{postsError}</p>
                <button
                  type="button"
                  onClick={() => setRetryKey((k) => k + 1)}
                  className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold"
                >
                  {t('retry')}
                </button>
              </div>
            ) : shownPosts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center">
                <p className="text-sm text-slate-500">{t('noPostsYet')}</p>
              </div>
            ) : (
              shownPosts.map((p) => (
                <PostCard
                  key={p.id}
                  post={p}
                  usersMap={usersMap}
                  isFollowingAuthor={followingIds.includes(p.authorId)}
                  isSaved={savedPostIds.includes(p.id)}
                  isAdmin={isAdmin}
                  onNeedUsers={onNeedUsers}
                  onToggleFollowAuthor={onToggleFollow}
                  onToggleSave={onToggleSave}
                  onOpenProfile={onOpenProfile}
                  onSelectHashtag={onSelectHashtag}
                  onEditPost={onEditPost}
                  onReportPost={onReportPost}
                />
              ))
            )}
          </div>
        </>
      )}

      <ImageLightboxModal
        src={lightboxImage?.src || null}
        alt={lightboxImage?.alt || ''}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};

export const EditProfileView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { profile, syncAuthDisplayName } = useAuth();
  const { t, isRTL } = useLanguage();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [usernameTaken, setUsernameTaken] = useState(false);
  const [bio, setBio] = useState(profile?.bio || '');
  const [country, setCountry] = useState(profile?.country || '');
  const [interests, setInterests] = useState((profile?.interests || []).join(', '));
  const [photoURL, setPhotoURL] = useState(profile?.photoURL || '');
  const [coverURL, setCoverURL] = useState(profile?.coverURL || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dirtyRef = useRef(false);

  useEffect(() => {
    dirtyRef.current = false;
  }, [profile?.uid]);

  useEffect(() => {
    if (!profile || dirtyRef.current) return;
    setDisplayName(profile.displayName || '');
    setUsername(profile.username || '');
    setBio(profile.bio || '');
    setCountry(profile.country || '');
    setInterests((profile.interests || []).join(', '));
    setPhotoURL(profile.photoURL || '');
    setCoverURL(profile.coverURL || '');
  }, [profile]);

  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const cleanName = displayName.trim().slice(0, 60);
    const cleanUsername = username.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_.]/g, '').slice(0, 30);
    if (!cleanName) {
      setError(t('displayName'));
      return;
    }
    if (cleanUsername.length < 3) {
      setError(t('usernameTooShort'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const available = await isUsernameAvailable(cleanUsername, profile.uid);
      if (!available) { setUsernameTaken(true); setError(t('usernameTaken')); return; }
      const parsedInterests = interests
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 15);
      await updateUserPublicProfile(profile.uid, {
        displayName: cleanName,
        username: cleanUsername,
        bio: bio.trim().slice(0, 300),
        country: country.trim().slice(0, 64),
        interests: parsedInterests,
        photoURL,
        coverURL,
      });
      await syncAuthDisplayName(cleanName);
      onBack();
    } catch (err) {
      setError(err instanceof Error && err.message === 'usernameTaken' ? t('usernameTaken') : t('errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300"
      >
        <BackIcon className="w-4 h-4" />
        <span>{t('back')}</span>
      </button>

      <form
        onSubmit={handleSave}
        className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-6 space-y-4"
      >
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          {t('editProfile')}
        </h1>

        {sanitizeMediaUrl(coverURL) && (
          <div className="relative h-36 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
            <AmbientImageBackdrop
              src={coverURL}
              className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-50"
            />
            <MediaImage
              src={coverURL}
              alt={t('changeCover')}
              className="relative z-[1] w-full h-full object-contain"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <UserAvatar src={photoURL} name={displayName || 'V'} sizeClass="w-16 h-16" />
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            <Camera className="w-4 h-4" />
            <span>{t('changeAvatar')}</span>
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                setError('');
                try {
                  dirtyRef.current = true;
                  setPhotoURL(await compressImageFile(f, 512, 90000));
                } catch (err) {
                  setError(err instanceof Error ? err.message : t('errorGeneric'));
                }
              }}
              className="hidden"
            />
          </label>
          {photoURL && (
            <button
              type="button"
              onClick={() => {
                dirtyRef.current = true;
                setPhotoURL('');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('removePhoto')}</span>
            </button>
          )}
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            <Camera className="w-4 h-4" />
            <span>{t('changeCover')}</span>
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                setError('');
                try {
                  dirtyRef.current = true;
                  setCoverURL(await compressImageFile(f, 1200, 120000));
                } catch (err) {
                  setError(err instanceof Error ? err.message : t('errorGeneric'));
                }
              }}
              className="hidden"
            />
          </label>
          {coverURL && (
            <button
              type="button"
              onClick={() => {
                dirtyRef.current = true;
                setCoverURL('');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('removePhoto')}</span>
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('displayName')}
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => {
                dirtyRef.current = true;
                setDisplayName(e.target.value);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('username')}
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={username}
              onChange={(e) => {
                dirtyRef.current = true;
                setUsername(e.target.value.replace(/^@+/, ''));
                setUsernameTaken(false);
              }}
              onBlur={async () => { try { setUsernameTaken(!(await isUsernameAvailable(username, profile?.uid))); } catch { setUsernameTaken(false); } }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
            {usernameTaken && <p className="mt-1 text-xs text-rose-600">{t('usernameTaken')}</p>}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            {t('bio')}
          </label>
          <textarea
            rows={3}
            maxLength={300}
            value={bio}
            onChange={(e) => {
              dirtyRef.current = true;
              setBio(e.target.value);
            }}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('country')}
            </label>
            <input
              type="text"
              value={country}
              onChange={(e) => {
                dirtyRef.current = true;
                setCountry(e.target.value);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('interests')}
            </label>
            <input
              type="text"
              value={interests}
              onChange={(e) => {
                dirtyRef.current = true;
                setInterests(e.target.value);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {error && <p className="text-xs text-rose-600">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-sm font-semibold min-h-[44px]"
        >
          {busy ? t('loading') : t('save')}
        </button>
      </form>
    </div>
  );
};

export const FollowersFollowingView: React.FC<{
  targetUid: string;
  initialTab: 'followers' | 'following';
  users: UserPublic[];
  myFollowingIds: string[];
  blockedUserIds?: string[];
  isAdmin?: boolean;
  onToggleFollow: (uid: string) => void;
  onOpenProfile: (uid: string) => void;
  onBack: () => void;
}> = ({
  targetUid,
  initialTab,
  users,
  myFollowingIds,
  blockedUserIds = [],
  isAdmin = false,
  onToggleFollow,
  onOpenProfile,
  onBack,
}) => {
  const { profile } = useAuth();
  const { t, isRTL } = useLanguage();
  const [tab, setTab] = useState<'followers' | 'following'>(initialTab);
  const [followerUids, setFollowerUids] = useState<string[]>([]);
  const [followingUids, setFollowingUids] = useState<string[]>([]);
  const [resolvedUsers, setResolvedUsers] = useState<Record<string, UserPublic>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const usersRef = useRef(users);
  usersRef.current = users;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const followTRef = useRef(t);
  followTRef.current = t;

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadFollowLists = useCallback(async () => {
    if (!targetUid) {
      setFollowerUids([]);
      setFollowingUids([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [followers, following] = await Promise.all([
        getFollowerIds(targetUid),
        getFollowingIds(targetUid),
      ]);
      setFollowerUids(followers);
      setFollowingUids(following);

      const knownByUid = new Map<string, UserPublic>();
      usersRef.current.forEach((u) => knownByUid.set(u.uid, u));
      if (profileRef.current) knownByUid.set(profileRef.current.uid, profileRef.current);

      const neededUids = Array.from(new Set([...followers, ...following, targetUid]));
      const missingUids = neededUids.filter((uid) => !knownByUid.has(uid));

      if (missingUids.length > 0) {
        const fetched = await fetchUsersByIds(missingUids);
        fetched.forEach((u) => knownByUid.set(u.uid, u));
      }

      const nextMap: Record<string, UserPublic> = {};
      knownByUid.forEach((u, uid) => {
        nextMap[uid] = u;
      });
      setResolvedUsers(nextMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : followTRef.current('followersLoadError'));
    } finally {
      setLoading(false);
    }
  }, [targetUid]);

  useEffect(() => {
    loadFollowLists();
  }, [loadFollowLists]);

  // Reflect immediate follow/unfollow actions on own following list or viewed profile's followers list
  const effectiveFollowerUids = useMemo(() => {
    if (!profile || targetUid === profile.uid) return followerUids;
    const amFollowing = myFollowingIds.includes(targetUid);
    const existsInList = followerUids.includes(profile.uid);
    if (amFollowing && !existsInList) return [profile.uid, ...followerUids];
    if (!amFollowing && existsInList) return followerUids.filter((id) => id !== profile.uid);
    return followerUids;
  }, [followerUids, myFollowingIds, profile, targetUid]);

  const effectiveFollowingUids = useMemo(() => {
    if (profile && targetUid === profile.uid) {
      return myFollowingIds;
    }
    return followingUids;
  }, [followingUids, myFollowingIds, profile, targetUid]);

  const activeIds = tab === 'followers' ? effectiveFollowerUids : effectiveFollowingUids;

  const list = useMemo(() => {
    const items: UserPublic[] = [];
    for (const uid of activeIds) {
      const userObj =
        resolvedUsers[uid] ||
        users.find((u) => u.uid === uid) ||
        (profile && profile.uid === uid ? profile : undefined);
      if (userObj) items.push(userObj);
    }
    return items;
  }, [activeIds, resolvedUsers, users, profile]);

  const targetUser =
    resolvedUsers[targetUid] ||
    users.find((u) => u.uid === targetUid) ||
    (profile && profile.uid === targetUid ? profile : null);

  const isBlockedRestricted = Boolean(
    profile?.uid !== targetUid && !isAdmin && blockedUserIds.includes(targetUid)
  );

  const isPrivateRestricted = Boolean(
    targetUser?.isPrivateAccount &&
      profile?.uid !== targetUid &&
      !isAdmin &&
      !myFollowingIds.includes(targetUid)
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          <BackIcon className="w-4 h-4" />
          <span>{t('back')}</span>
        </button>
        {targetUser && (
          <span className="text-xs font-medium text-slate-500 truncate">
            {targetUser.displayName} (@<span dir="ltr">{String(targetUser.username || '').replace(/^@+/, '')}</span>)
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setTab('followers')}
          className={`py-2 rounded-lg text-xs font-semibold ${
            tab === 'followers'
              ? 'bg-white dark:bg-slate-800 text-violet-600 dark:text-cyan-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {t('followers')} ({effectiveFollowerUids.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('following')}
          className={`py-2 rounded-lg text-xs font-semibold ${
            tab === 'following'
              ? 'bg-white dark:bg-slate-800 text-violet-600 dark:text-cyan-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {t('following')} ({effectiveFollowingUids.length})
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] divide-y divide-slate-100 dark:divide-slate-800">
        {loading ? (
          <p className="p-8 text-center text-xs text-slate-500">{t('loading')}</p>
        ) : error ? (
          <div className="p-6 text-center space-y-3">
            <p className="text-xs text-rose-600">{error}</p>
            <button
              type="button"
              onClick={loadFollowLists}
              className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold"
            >
              {t('retry')}
            </button>
          </div>
        ) : isBlockedRestricted ? (
          <div className="p-8 text-center space-y-2">
            <Ban className="w-5 h-5 mx-auto text-rose-500" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {t('blockedProfileTitle')}
            </p>
            <p className="text-xs text-slate-500">{t('blockedProfileDesc')}</p>
          </div>
        ) : isPrivateRestricted ? (
          <div className="p-8 text-center space-y-2">
            <Lock className="w-5 h-5 mx-auto text-slate-400" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {t('privateAccountTitle')}
            </p>
            <p className="text-xs text-slate-500">{t('privateAccountDesc')}</p>
          </div>
        ) : list.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">
            {tab === 'followers' ? t('noFollowersYet') : t('noFollowingYet')}
          </p>
        ) : (
          list.map((u) => {
            const isF = myFollowingIds.includes(u.uid);
            return (
              <div key={u.uid} className="p-4 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpenProfile(u.uid)}
                  className="flex items-center gap-3 text-start min-w-0 flex-1 group"
                >
                  <UserAvatar src={u.photoURL} name={u.displayName} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-cyan-400 truncate">
                        {u.displayName}
                      </p>
                      {u.isVerified && (
                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-blue-600 text-white shrink-0">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">@<span dir="ltr">{String(u.username || '').replace(/^@+/, '')}</span></p>
                  </div>
                </button>
                {u.uid !== profile?.uid && (
                  <button
                    type="button"
                    onClick={() => onToggleFollow(u.uid)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-medium shrink-0 ${
                      isF
                        ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        : 'bg-violet-600 text-white hover:bg-violet-700'
                    }`}
                  >
                    {isF ? t('unfollow') : t('follow')}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
