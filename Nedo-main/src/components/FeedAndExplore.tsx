import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Hash, Plus, Search as SearchIcon, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  loadFeedTelemetry,
  markPostNotInterested,
  rankFeedPosts,
  rankTrendingPosts,
  recordPostDwell,
  recordPostImpression,
  unmarkPostNotInterested,
} from '../services/feedAlgorithm';
import { recordAdClick, recordAdImpression } from '../services/vybeData';
import type {
  Advertisement,
  Community,
  MarketplaceProduct,
  Post,
  UserPublic,
} from '../types/vybe';
import { sanitizeExternalUrl } from '../utils/imageCompressor';
import { AmbientImageBackdrop, MediaImage, UserAvatar } from './MediaImage';
import { PostCard } from './PostCard';

const FeedPostTracker: React.FC<{
  post: Post;
  children: React.ReactNode;
}> = ({ post, children }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const enteredAtRef = useRef<number | null>(null);
  const impressionLoggedRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const flushDwell = () => {
      if (enteredAtRef.current !== null) {
        const dwell = Date.now() - enteredAtRef.current;
        enteredAtRef.current = null;
        if (dwell >= 400) {
          recordPostDwell(post.id, dwell, post.authorId, post.hashtags || []);
        }
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          if (!impressionLoggedRef.current) {
            impressionLoggedRef.current = true;
            recordPostImpression(post.id);
          }
          if (enteredAtRef.current === null) {
            enteredAtRef.current = Date.now();
          }
        } else {
          flushDwell();
        }
      },
      { threshold: 0.55 }
    );

    observer.observe(el);
    return () => {
      flushDwell();
      observer.disconnect();
    };
  }, [post.id, post.authorId, post.hashtags]);

  return <div ref={ref}>{children}</div>;
};

const SponsoredFeedCard: React.FC<{ ad: Advertisement }> = ({ ad }) => {
  const { t } = useLanguage();
  const ref = useRef<HTMLDivElement | null>(null);
  const impressionLoggedRef = useRef(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[0];
      if (entry?.isIntersecting && !impressionLoggedRef.current) {
        impressionLoggedRef.current = true;
        void recordAdImpression(ad.id);
      }
    }, { threshold: 0.5 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ad.id]);

  return (
    <article ref={ref} className="rounded-2xl border border-violet-200 dark:border-violet-900/50 bg-gradient-to-br from-violet-50/70 via-white to-cyan-50/40 dark:from-[#12172E] dark:to-[#0D1426] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span className="font-semibold text-violet-600 dark:text-cyan-400">{ad.sponsorName}</span>
        <span className="rounded-full border border-violet-200 dark:border-violet-800 px-2 py-1">{t('sponsored')}</span>
      </div>
      <h3 className="mt-2 font-display text-base font-bold text-slate-900 dark:text-white">{ad.title}</h3>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{ad.body}</p>
      {ad.imageUrl && (
        <div className="mt-3 rounded-xl overflow-hidden max-h-72 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
          <MediaImage src={ad.imageUrl} alt={ad.title} className="w-full h-auto max-h-72 object-contain" />
        </div>
      )}
      {ad.targetUrl && (
        <a href={sanitizeExternalUrl(ad.targetUrl)} target="_blank" rel="noopener noreferrer"
          onClick={() => void recordAdClick(ad.id)}
          className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold">
          <span>{ad.ctaLabel || 'Learn More'}</span><ExternalLink className="w-3.5 h-3.5" />
        </a>
      )}
    </article>
  );
};

interface HomeFeedProps {
  posts: Post[];
  users?: UserPublic[];
  usersMap?: Record<string, UserPublic>;
  ads: Advertisement[];
  followingIds: string[];
  savedPostIds: string[];
  blockedUserIds: string[];
  onNeedUsers?: (uids: string[]) => void;
  onToggleFollow: (uid: string) => void;
  onToggleSave: (postId: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenCreatePost: () => void;
  onEditPost: (post: Post) => void;
  onReportPost: (postId: string) => void;
  onSelectHashtag: (tag: string) => void;
}

export const HomeFeedView: React.FC<HomeFeedProps> = ({
  posts,
  users = [],
  usersMap,
  ads,
  followingIds,
  savedPostIds,
  blockedUserIds,
  onNeedUsers,
  onToggleFollow,
  onToggleSave,
  onOpenProfile,
  onOpenCreatePost,
  onEditPost,
  onReportPost,
  onSelectHashtag,
}) => {
  const { profile } = useAuth();
  const { t } = useLanguage();
  const [tab, setTab] = useState<'for_you' | 'following' | 'popular'>('for_you');
  const [telemetryVersion, setTelemetryVersion] = useState(0);
  const [lastHiddenPost, setLastHiddenPost] = useState<Post | null>(null);

  const creatorFollowersMap = useMemo(() => {
    const map: Record<string, number> = {};
    users.forEach((u) => {
      map[u.uid] = u.followersCount || 0;
    });
    return map;
  }, [users]);

  const visiblePosts = useMemo(() => {
    const telemetry = loadFeedTelemetry();
    const hiddenSet = new Set(telemetry.hiddenPostIds);
    const filtered = posts.filter(
      (p) => !blockedUserIds.includes(p.authorId) && !hiddenSet.has(p.id)
    );

    if (tab === 'following') {
      return filtered.filter(
        (p) => followingIds.includes(p.authorId) || p.authorId === profile?.uid
      );
    }
    if (tab === 'popular') {
      return rankTrendingPosts(filtered, blockedUserIds).map((r) => r.post);
    }

    return rankFeedPosts({
      posts: filtered,
      viewerUid: profile?.uid,
      viewerInterests: profile?.interests || [],
      followingIds,
      savedPostIds,
      blockedUserIds,
      creatorFollowersMap,
      telemetry,
    }).map((r) => r.post);
  }, [
    posts,
    blockedUserIds,
    tab,
    followingIds,
    profile,
    savedPostIds,
    creatorFollowersMap,
    telemetryVersion,
  ]);

  const handleNotInterested = (post: Post) => {
    markPostNotInterested(post);
    setLastHiddenPost(post);
    setTelemetryVersion((v) => v + 1);
  };

  const handleUndoHide = () => {
    if (!lastHiddenPost) return;
    unmarkPostNotInterested(lastHiddenPost);
    setLastHiddenPost(null);
    setTelemetryVersion((v) => v + 1);
  };

  const activeAds = useMemo(() => ads.filter((ad) => ad.status === 'active'), [ads]);

  return (
    <div className="space-y-5">
      {/* Quick Composer Trigger */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-4 flex items-center gap-3">
        <UserAvatar
          src={profile?.photoURL}
          name={profile?.displayName || 'V'}
          sizeClass="w-10 h-10"
        />
        <button
          type="button"
          onClick={onOpenCreatePost}
          className="flex-1 text-start px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-sm text-slate-500 dark:text-slate-400 transition-colors min-h-[44px]"
        >
          {t('whatsOnYourMind')}
        </button>
        <button
          type="button"
          onClick={onOpenCreatePost}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">{t('createPost')}</span>
        </button>
      </div>

      {/* Feed Filter Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
        {(
          [
            ['for_you', t('forYou')],
            ['following', t('following')],
            ['popular', t('popular')],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
              tab === key
                ? 'bg-white dark:bg-slate-800 text-violet-600 dark:text-cyan-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {lastHiddenPost && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
          <span className="text-slate-600 dark:text-slate-300">{t('postHiddenNotice')}</span>
          <button
            type="button"
            onClick={handleUndoHide}
            className="font-semibold text-violet-600 dark:text-cyan-400 hover:underline shrink-0"
          >
            {t('undo')}
          </button>
        </div>
      )}

      {/* Feed Stream */}
      {visiblePosts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {tab === 'following' ? t('emptyFollowingFeed') : t('noPostsYet')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePosts.map((post, index) => (
            <React.Fragment key={post.id}>
              <FeedPostTracker post={post}>
                <PostCard
                  post={post}
                  usersMap={usersMap}
                  isFollowingAuthor={followingIds.includes(post.authorId)}
                  isSaved={savedPostIds.includes(post.id)}
                  onNeedUsers={onNeedUsers}
                  onToggleFollowAuthor={onToggleFollow}
                  onToggleSave={onToggleSave}
                  onOpenProfile={onOpenProfile}
                  onSelectHashtag={onSelectHashtag}
                  onEditPost={onEditPost}
                  onReportPost={onReportPost}
                  onNotInterested={handleNotInterested}
                />
              </FeedPostTracker>
              {activeAds.length > 0 && (index + 1) % 5 === 0 && (
                <SponsoredFeedCard ad={activeAds[Math.floor(index / 5) % activeAds.length]} />
              )}
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};

interface ExploreViewProps {
  posts: Post[];
  users: UserPublic[];
  usersMap?: Record<string, UserPublic>;
  communities: Community[];
  followingIds: string[];
  blockedUserIds?: string[];
  onToggleFollow: (uid: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenPost?: (post: Post) => void;
  onOpenCommunity: (c: Community) => void;
  onSelectHashtag: (tag: string) => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  posts,
  users,
  usersMap,
  communities,
  followingIds,
  blockedUserIds = [],
  onToggleFollow,
  onOpenProfile,
  onOpenPost,
  onOpenCommunity,
  onSelectHashtag,
}) => {
  const { profile } = useAuth();
  const { t } = useLanguage();

  const rankedTrending = useMemo(
    () => rankTrendingPosts(posts, blockedUserIds),
    [posts, blockedUserIds]
  );

  const trendingTags = useMemo(() => {
    const weights = new Map<string, { count: number; score: number }>();
    rankedTrending.forEach(({ post, score }) => {
      (post.hashtags || []).forEach((tag) => {
        const clean = tag.toLowerCase();
        const prev = weights.get(clean) || { count: 0, score: 0 };
        weights.set(clean, {
          count: prev.count + 1,
          score: prev.score + Math.max(1, score),
        });
      });
    });
    return Array.from(weights.entries())
      .sort((a, b) => b[1].score - a[1].score)
      .slice(0, 10)
      .map(([tag, info]) => [tag, info.count] as [string, number]);
  }, [rankedTrending]);

  const creators = useMemo(
    () =>
      users
        .filter((u) => u.uid !== profile?.uid && !blockedUserIds.includes(u.uid))
        .sort((a, b) => (b.followersCount || 0) - (a.followersCount || 0))
        .slice(0, 6),
    [users, profile?.uid, blockedUserIds]
  );

  const trendingPosts = useMemo(
    () => rankedTrending.slice(0, 6).map((r) => r.post),
    [rankedTrending]
  );

  return (
    <div className="space-y-6">
      {/* Trending Hashtags */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
          {t('trendingHashtags')}
        </h2>
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {trendingTags.map(([tag, count]) => (
            <button
              key={tag}
              type="button"
              onClick={() => onSelectHashtag(tag)}
              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-violet-400 dark:hover:border-cyan-500 text-start transition-colors min-h-[44px]"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white truncate">
                <Hash className="w-3.5 h-3.5 text-violet-600 dark:text-cyan-400 shrink-0" />
                <span className="truncate">{tag}</span>
              </span>
              <span className="text-xs text-slate-500 tabular-nums">{count}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Popular Creators */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
          {t('popularCreators')}
        </h2>
        <div className="mt-3 grid sm:grid-cols-2 gap-3">
          {creators.map((u) => {
            const isF = followingIds.includes(u.uid);
            return (
              <div
                key={u.uid}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(u.uid)}
                  className="flex items-center gap-2.5 min-w-0 text-start"
                >
                  <UserAvatar src={u.photoURL} name={u.displayName} sizeClass="w-10 h-10" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {u.displayName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      @{u.username} · {u.followersCount} {t('followers')}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFollow(u.uid)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 min-h-[36px] ${
                    isF
                      ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      : 'bg-violet-600 text-white hover:bg-violet-700'
                  }`}
                >
                  {isF ? t('unfollow') : t('follow')}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Popular Communities */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-5">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
          {t('popularCommunities')}
        </h2>
        <div className="mt-3 grid sm:grid-cols-2 gap-3">
          {communities.slice(0, 4).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onOpenCommunity(c)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden text-start hover:border-violet-400 transition-colors"
            >
              <div className="relative aspect-[16/9] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                <AmbientImageBackdrop
                  src={c.coverUrl}
                  className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-45"
                />
                <MediaImage
                  src={c.coverUrl}
                  alt={c.name}
                  fallbackText={c.name}
                  className="relative z-[1] w-full h-full object-contain"
                />
              </div>
              <div className="p-3">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {c.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{c.membersCount}</span>
                  <span>· {c.category}</span>
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Trending Posts */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white px-1">
          {t('trendingPosts')}
        </h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {trendingPosts.map((p) => {
            const liveAuthor = usersMap?.[p.authorId];
            const authorPhoto = liveAuthor ? liveAuthor.photoURL : p.authorPhoto;
            const authorName = liveAuthor?.displayName || p.authorName;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => (onOpenPost ? onOpenPost(p) : onOpenProfile(p.authorId))}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-4 text-start hover:border-violet-400 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <UserAvatar src={authorPhoto} name={authorName} sizeClass="w-7 h-7" />
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {authorName}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
                  {p.content}
                </p>
                <p className="mt-2 text-xs text-slate-400 tabular-nums">
                  {p.likesCount} {t('likes')} · {p.commentsCount} {t('comments')}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

interface GlobalSearchViewProps {
  initialQuery?: string;
  posts: Post[];
  users: UserPublic[];
  usersMap?: Record<string, UserPublic>;
  communities: Community[];
  products: MarketplaceProduct[];
  blockedUserIds?: string[];
  onOpenProfile: (uid: string) => void;
  onOpenPost?: (post: Post) => void;
  onOpenCommunity: (c: Community) => void;
  onOpenProduct: (p: MarketplaceProduct) => void;
}

export const GlobalSearchView: React.FC<GlobalSearchViewProps> = ({
  initialQuery = '',
  posts,
  users,
  usersMap,
  communities,
  products,
  blockedUserIds = [],
  onOpenProfile,
  onOpenPost,
  onOpenCommunity,
  onOpenProduct,
}) => {
  const { t } = useLanguage();
  const [queryText, setQueryText] = useState(initialQuery);

  const q = queryText.trim().toLowerCase().replace(/^#/, '');

  const unblockedUsers = useMemo(
    () => users.filter((u) => !blockedUserIds.includes(u.uid)),
    [users, blockedUserIds]
  );

  const unblockedPosts = useMemo(
    () => posts.filter((p) => !blockedUserIds.includes(p.authorId)),
    [posts, blockedUserIds]
  );

  const unblockedProducts = useMemo(
    () => products.filter((pr) => !blockedUserIds.includes(pr.sellerId)),
    [products, blockedUserIds]
  );

  const matchedUsers = useMemo(
    () =>
      !q
        ? unblockedUsers.slice(0, 6)
        : unblockedUsers.filter(
            (u) =>
              u.displayName.toLowerCase().includes(q) ||
              u.username.toLowerCase().includes(q) ||
              (u.bio || '').toLowerCase().includes(q)
          ),
    [q, unblockedUsers]
  );

  const matchedPosts = useMemo(
    () =>
      !q
        ? unblockedPosts.slice(0, 6)
        : unblockedPosts.filter(
            (p) =>
              p.content.toLowerCase().includes(q) ||
              (p.hashtags || []).some((h) => h.includes(q))
          ),
    [q, unblockedPosts]
  );

  const matchedComms = useMemo(
    () =>
      !q
        ? communities.slice(0, 4)
        : communities.filter(
            (c) =>
              c.name.toLowerCase().includes(q) ||
              c.description.toLowerCase().includes(q) ||
              c.category.toLowerCase().includes(q)
          ),
    [q, communities]
  );

  const matchedProducts = useMemo(
    () =>
      !q
        ? unblockedProducts.slice(0, 4)
        : unblockedProducts.filter(
            (pr) =>
              pr.title.toLowerCase().includes(q) ||
              pr.category.toLowerCase().includes(q)
          ),
    [q, unblockedProducts]
  );

  return (
    <div className="space-y-5">
      <div className="relative">
        <SearchIcon className="w-4 h-4 text-slate-400 absolute start-4 top-3.5" />
        <input
          type="search"
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder={t('searchPlaceholder')}
          className="w-full ps-11 pe-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500 min-h-[44px]"
        />
      </div>

      <div className="space-y-5">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-4">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-3">
            {t('popularCreators')} ({matchedUsers.length})
          </h3>
          {matchedUsers.length === 0 ? (
            <p className="text-xs text-slate-500">{t('noResults')}</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-2.5">
              {matchedUsers.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => onOpenProfile(u.uid)}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900 text-start"
                >
                  <UserAvatar src={u.photoURL} name={u.displayName} sizeClass="w-9 h-9" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {u.displayName}
                    </p>
                    <p className="text-xs text-slate-500 truncate" dir="ltr">@{u.username}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-4">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-3">
            {t('posts')} ({matchedPosts.length})
          </h3>
          <div className="space-y-2.5">
            {matchedPosts.length === 0 ? <p className="text-xs text-slate-500">{t('noResults')}</p> : matchedPosts.map((p) => {
              const liveAuthor = usersMap?.[p.authorId];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => (onOpenPost ? onOpenPost(p) : onOpenProfile(p.authorId))}
                  className="w-full p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-violet-400 text-start"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {liveAuthor?.displayName || p.authorName} · @{liveAuthor?.username || p.authorUsername}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {p.content}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid sm:grid-cols-2 gap-4">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-4">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-2">
              {t('navCommunities')} ({matchedComms.length})
            </h3>
            <div className="space-y-2">
              {matchedComms.length === 0 ? <p className="text-xs text-slate-500">{t('noResults')}</p> : matchedComms.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onOpenCommunity(c)}
                  className="w-full p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900 text-start"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{c.name}</p>
                  <p className="text-xs text-slate-500">{c.category}</p>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1426] p-4">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-2">
              {t('navMarketplace')} ({matchedProducts.length})
            </h3>
            <div className="space-y-2">
              {matchedProducts.length === 0 ? <p className="text-xs text-slate-500">{t('noResults')}</p> : matchedProducts.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => onOpenProduct(pr)}
                  className="w-full p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900 text-start flex items-center justify-between"
                >
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {pr.title}
                  </span>
                  <span className="text-xs font-mono text-violet-600 dark:text-cyan-400" dir="ltr">
                    ${pr.price}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
