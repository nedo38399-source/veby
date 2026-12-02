import type { Post } from '../types/vybe';

export type DistributionTier = 'seed' | 'expanding' | 'viral' | 'throttled';

export interface PostTelemetryEntry {
  impressions: number;
  totalDwellMs: number;
  lastSeenAt: number;
}

export interface FeedTelemetryState {
  hiddenPostIds: string[];
  dislikedHashtags: Record<string, number>;
  dislikedAuthors: Record<string, number>;
  likedHashtags: Record<string, number>;
  authorAffinity: Record<string, number>;
  postMetrics: Record<string, PostTelemetryEntry>;
}

export interface RankedPostResult {
  post: Post;
  score: number;
  tier: DistributionTier;
  engagementRate: number;
  spamPenalty: number;
}

export interface RankFeedInput {
  posts: Post[];
  viewerUid?: string;
  viewerInterests?: string[];
  followingIds: string[];
  savedPostIds: string[];
  blockedUserIds: string[];
  creatorFollowersMap?: Record<string, number>;
  telemetry?: FeedTelemetryState;
  nowMs?: number;
}

const TELEMETRY_STORAGE_KEY = 'vybe_feed_telemetry_v1';

export function createEmptyTelemetry(): FeedTelemetryState {
  return {
    hiddenPostIds: [],
    dislikedHashtags: {},
    dislikedAuthors: {},
    likedHashtags: {},
    authorAffinity: {},
    postMetrics: {},
  };
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage restriction
  }
  return null;
}

function isPlainRecord(val: unknown): val is Record<string, any> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function loadFeedTelemetry(): FeedTelemetryState {
  const storage = getSafeStorage();
  if (!storage) return createEmptyTelemetry();
  try {
    const raw = storage.getItem(TELEMETRY_STORAGE_KEY);
    if (!raw) return createEmptyTelemetry();
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainRecord(parsed)) return createEmptyTelemetry();
    return {
      hiddenPostIds: Array.isArray(parsed.hiddenPostIds)
        ? parsed.hiddenPostIds.filter((id): id is string => typeof id === 'string').slice(-150)
        : [],
      dislikedHashtags: isPlainRecord(parsed.dislikedHashtags) ? parsed.dislikedHashtags : {},
      dislikedAuthors: isPlainRecord(parsed.dislikedAuthors) ? parsed.dislikedAuthors : {},
      likedHashtags: isPlainRecord(parsed.likedHashtags) ? parsed.likedHashtags : {},
      authorAffinity: isPlainRecord(parsed.authorAffinity) ? parsed.authorAffinity : {},
      postMetrics: isPlainRecord(parsed.postMetrics) ? parsed.postMetrics : {},
    };
  } catch {
    return createEmptyTelemetry();
  }
}

export function saveFeedTelemetry(state: FeedTelemetryState): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    // Cap postMetrics to the 120 most recent entries to keep storage light
    const entries = Object.entries(state.postMetrics);
    if (entries.length > 120) {
      entries.sort((a, b) => (b[1].lastSeenAt || 0) - (a[1].lastSeenAt || 0));
      state = {
        ...state,
        postMetrics: Object.fromEntries(entries.slice(0, 120)),
      };
    }
    storage.setItem(TELEMETRY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function recordPostImpression(postId: string, nowMs = Date.now()): FeedTelemetryState {
  const state = loadFeedTelemetry();
  const prev = state.postMetrics[postId] || { impressions: 0, totalDwellMs: 0, lastSeenAt: 0 };
  const next: FeedTelemetryState = {
    ...state,
    postMetrics: {
      ...state.postMetrics,
      [postId]: {
        impressions: prev.impressions + 1,
        totalDwellMs: prev.totalDwellMs,
        lastSeenAt: nowMs,
      },
    },
  };
  saveFeedTelemetry(next);
  return next;
}

export function recordPostDwell(
  postId: string,
  dwellMs: number,
  authorId?: string,
  hashtags?: string[],
  nowMs = Date.now()
): FeedTelemetryState {
  const clamped = Math.max(0, Math.min(dwellMs, 60000));
  const state = loadFeedTelemetry();
  const prev = state.postMetrics[postId] || { impressions: 1, totalDwellMs: 0, lastSeenAt: 0 };
  const nextLikedHashtags = { ...state.likedHashtags };
  const nextAuthorAffinity = { ...state.authorAffinity };

  if (clamped >= 3500) {
    (hashtags || []).forEach((tag) => {
      const clean = tag.toLowerCase();
      nextLikedHashtags[clean] = (nextLikedHashtags[clean] || 0) + 1;
    });
    if (authorId) {
      nextAuthorAffinity[authorId] = (nextAuthorAffinity[authorId] || 0) + 1;
    }
  }

  const next: FeedTelemetryState = {
    ...state,
    likedHashtags: nextLikedHashtags,
    authorAffinity: nextAuthorAffinity,
    postMetrics: {
      ...state.postMetrics,
      [postId]: {
        impressions: Math.max(1, prev.impressions),
        totalDwellMs: prev.totalDwellMs + clamped,
        lastSeenAt: nowMs,
      },
    },
  };
  saveFeedTelemetry(next);
  return next;
}

export function recordPositiveInteraction(
  authorId: string,
  hashtags: string[] = [],
  weight = 2
): FeedTelemetryState {
  const state = loadFeedTelemetry();
  const nextLikedHashtags = { ...state.likedHashtags };
  hashtags.forEach((tag) => {
    const clean = tag.toLowerCase();
    nextLikedHashtags[clean] = (nextLikedHashtags[clean] || 0) + weight;
  });
  const next: FeedTelemetryState = {
    ...state,
    likedHashtags: nextLikedHashtags,
    authorAffinity: {
      ...state.authorAffinity,
      [authorId]: (state.authorAffinity[authorId] || 0) + weight,
    },
  };
  saveFeedTelemetry(next);
  return next;
}

export function markPostNotInterested(post: Post): FeedTelemetryState {
  const state = loadFeedTelemetry();
  const hiddenSet = new Set(state.hiddenPostIds);
  hiddenSet.add(post.id);

  const nextDislikedTags = { ...state.dislikedHashtags };
  (post.hashtags || []).forEach((tag) => {
    const clean = tag.toLowerCase();
    nextDislikedTags[clean] = (nextDislikedTags[clean] || 0) + 1;
  });

  const next: FeedTelemetryState = {
    ...state,
    hiddenPostIds: Array.from(hiddenSet),
    dislikedHashtags: nextDislikedTags,
    dislikedAuthors: {
      ...state.dislikedAuthors,
      [post.authorId]: (state.dislikedAuthors[post.authorId] || 0) + 1,
    },
  };
  saveFeedTelemetry(next);
  return next;
}

export function unmarkPostNotInterested(post: Post): FeedTelemetryState {
  const state = loadFeedTelemetry();
  const nextDislikedTags = { ...state.dislikedHashtags };
  (post.hashtags || []).forEach((tag) => {
    const clean = tag.toLowerCase();
    if (nextDislikedTags[clean] > 1) {
      nextDislikedTags[clean] -= 1;
    } else {
      delete nextDislikedTags[clean];
    }
  });

  const nextDislikedAuthors = { ...state.dislikedAuthors };
  if (nextDislikedAuthors[post.authorId] > 1) {
    nextDislikedAuthors[post.authorId] -= 1;
  } else {
    delete nextDislikedAuthors[post.authorId];
  }

  const next: FeedTelemetryState = {
    ...state,
    hiddenPostIds: state.hiddenPostIds.filter((id) => id !== post.id),
    dislikedHashtags: nextDislikedTags,
    dislikedAuthors: nextDislikedAuthors,
  };
  saveFeedTelemetry(next);
  return next;
}

// ---------------------------------------------------------------------------
// Timestamp & Signal Calculations
// ---------------------------------------------------------------------------
export function getPostAgeHours(createdAt: unknown, nowMs = Date.now()): number {
  if (!createdAt) return 0.25;
  let ms = nowMs;
  if (typeof createdAt === 'object' && createdAt !== null && 'toDate' in createdAt && typeof (createdAt as { toDate: () => Date }).toDate === 'function') {
    ms = (createdAt as { toDate: () => Date }).toDate().getTime();
  } else if (typeof createdAt === 'object' && createdAt !== null && 'seconds' in createdAt && typeof (createdAt as { seconds: number }).seconds === 'number') {
    ms = (createdAt as { seconds: number }).seconds * 1000;
  } else if (typeof createdAt === 'number' || typeof createdAt === 'string' || createdAt instanceof Date) {
    const parsed = new Date(createdAt).getTime();
    if (!Number.isNaN(parsed)) ms = parsed;
  }
  return Math.max(0.1, (nowMs - ms) / 3600000);
}

/**
 * Prevents fake-like manipulation: raw likes are capped relative to genuine
 * high-effort actions (comments, shares, saves) when extreme imbalance occurs.
 */
export function computeEffectiveLikes(
  likesCount: number,
  commentsCount: number,
  sharesCount: number,
  savesCount = 0
): { effectiveLikes: number; suspiciousLikeRatio: boolean } {
  const likes = Math.max(0, likesCount || 0);
  const organicFloor = 18 + commentsCount * 6 + sharesCount * 8 + savesCount * 5;
  const suspiciousLikeRatio = likes > 45 && commentsCount === 0 && sharesCount === 0 && savesCount === 0;
  const effectiveLikes = suspiciousLikeRatio
    ? Math.min(likes, organicFloor) * 0.45
    : Math.min(likes, organicFloor);
  return { effectiveLikes, suspiciousLikeRatio };
}

/**
 * Detects hashtag stuffing, repetitive character spam, and link flooding.
 */
export function computeContentSpamPenalty(post: Post): {
  penalty: number;
  isSpammy: boolean;
} {
  const content = (post.content || '').trim();
  const hashtags = post.hashtags || [];
  let penalty = 0;

  if (hashtags.length > 7) {
    penalty += Math.min(45, (hashtags.length - 7) * 7);
  }

  // Repeated character flood (e.g., "aaaaaaa", "!!!!!!")
  if (/(.)\1{6,}/u.test(content)) {
    penalty += 22;
  }

  // Multiple external URLs in a single post
  const urlMatches = content.match(/https?:\/\/\S+/gi) || [];
  if (urlMatches.length >= 3) {
    penalty += 25;
  }

  // Excessive shouting in ASCII text
  const alphaChars = content.replace(/[^a-zA-Z]/g, '');
  if (alphaChars.length >= 24) {
    const upperChars = alphaChars.replace(/[^A-Z]/g, '').length;
    if (upperChars / alphaChars.length > 0.78) {
      penalty += 18;
    }
  }

  // Low-effort empty post with no media
  const hasMedia = Boolean(post.mediaUrls && post.mediaUrls.length > 0);
  if (!hasMedia && content.length < 8) {
    penalty += 12;
  }

  return {
    penalty,
    isSpammy: penalty >= 25,
  };
}

/**
 * Evaluates 4-stage progressive distribution:
 * - throttled: blocked from expansion due to spam or bot-like like spikes
 * - seed: initial exploration pool for fresh/new-creator content
 * - expanding: promoted after real organic discussion/saves/dwell
 * - viral: high-velocity multi-signal breakout content
 */
export function evaluateDistributionTier(params: {
  ageHours: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  engagementRate: number;
  suspiciousLikeRatio: boolean;
  isSpammy: boolean;
}): { tier: DistributionTier; stageBoost: number } {
  const {
    ageHours,
    likes,
    comments,
    shares,
    saves,
    engagementRate,
    suspiciousLikeRatio,
    isSpammy,
  } = params;

  if (isSpammy || suspiciousLikeRatio) {
    return { tier: 'throttled', stageBoost: -35 };
  }

  const organicHighIntent = comments * 2.5 + shares * 3 + saves * 2.5;
  const velocity = (likes * 0.5 + organicHighIntent * 2.2) / Math.pow(ageHours + 2, 1.15);

  if (
    (comments >= 3 || shares >= 2 || saves >= 3) &&
    velocity >= 1.8 &&
    engagementRate >= 0.08
  ) {
    return { tier: 'viral', stageBoost: 32 };
  }

  if (
    organicHighIntent >= 4 ||
    (likes >= 5 && engagementRate >= 0.06)
  ) {
    return { tier: 'expanding', stageBoost: 20 };
  }

  // Seed stage gives fresh posts a fair initial test window
  const freshnessTestBoost = ageHours <= 8 ? 16 : 6;
  return { tier: 'seed', stageBoost: freshnessTestBoost };
}

export function scoreSinglePost(
  post: Post,
  context: Omit<RankFeedInput, 'posts'>
): RankedPostResult {
  const nowMs = context.nowMs ?? Date.now();
  const telemetry = context.telemetry ?? createEmptyTelemetry();
  const ageHours = getPostAgeHours(post.createdAt, nowMs);

  const likes = Math.max(0, post.likesCount || 0);
  const comments = Math.max(0, post.commentsCount || 0);
  const shares = Math.max(0, post.sharesCount || 0);
  const isSavedByViewer = context.savedPostIds.includes(post.id);
  const saves = isSavedByViewer ? 1 : 0;

  const { effectiveLikes, suspiciousLikeRatio } = computeEffectiveLikes(
    likes,
    comments,
    shares,
    saves
  );
  const { penalty: spamPenalty, isSpammy } = computeContentSpamPenalty(post);

  // Dwell & estimated engagement rate
  const metrics = telemetry.postMetrics[post.id];
  const impressions = metrics?.impressions || 0;
  const avgDwellMs = impressions > 0 ? (metrics?.totalDwellMs || 0) / impressions : 0;

  const weightedInteractions = effectiveLikes + comments * 2.5 + shares * 3 + saves * 2.5;
  const estimatedReach = Math.max(12, impressions * 4 + likes + comments + shares);
  const engagementRate = Math.min(1, weightedInteractions / estimatedReach);

  // 1. Multi-signal engagement score (diminishing returns via log1p)
  const likeScore = Math.log1p(effectiveLikes) * 12;
  const commentScore = Math.log1p(comments) * 24;
  const shareScore = Math.log1p(shares) * 28;
  const saveScore = saves * 16;

  // Velocity rewards rapid organic discussion/sharing
  const velocityScore =
    ((comments * 3 + shares * 4 + effectiveLikes * 0.6) / Math.pow(ageHours + 2, 1.35)) * 18;

  // 2. View duration & skip fatigue
  let dwellScore = 0;
  if (avgDwellMs >= 2500) {
    dwellScore = Math.min(18, (avgDwellMs / 1000) * 1.8);
  } else if (impressions >= 3 && avgDwellMs > 0 && avgDwellMs < 900 && !isSavedByViewer) {
    // Exposure fatigue if viewer repeatedly scrolled right past
    dwellScore = -16;
  } else if (impressions >= 2) {
    dwellScore = -Math.min(14, (impressions - 1) * 4);
  }

  // 3. Recency decay (24h half-life curve)
  const recencyScore = 36 * Math.exp(-ageHours / 24);

  // 4. Viewer interest relevance (explicit interests + inferred interaction tags)
  const explicitInterests = new Set(
    (context.viewerInterests || []).map((t) => t.trim().toLowerCase()).filter(Boolean)
  );
  const postTags = (post.hashtags || []).map((t) => t.toLowerCase());
  const contentLower = (post.content || '').toLowerCase();

  let relevanceScore = 0;
  explicitInterests.forEach((interest) => {
    if (postTags.includes(interest)) {
      relevanceScore += 18;
    } else if (contentLower.includes(interest)) {
      relevanceScore += 9;
    }
  });
  postTags.forEach((tag) => {
    const inferredCount = telemetry.likedHashtags[tag] || 0;
    if (inferredCount > 0) {
      relevanceScore += Math.min(14, inferredCount * 3.5);
    }
  });
  relevanceScore = Math.min(42, relevanceScore);

  // 5. Relationship strength with author
  let relationshipScore = 0;
  if (context.viewerUid && post.authorId === context.viewerUid) {
    relationshipScore = ageHours <= 2 ? 24 : 8;
  } else if (context.followingIds.includes(post.authorId)) {
    relationshipScore = 26;
  }
  const authorAffinity = telemetry.authorAffinity[post.authorId] || 0;
  relationshipScore += Math.min(16, authorAffinity * 3);

  // 6. Content quality & completeness
  const hasMedia = Boolean(post.mediaUrls && post.mediaUrls.length > 0);
  const contentLen = (post.content || '').trim().length;
  let qualityScore = 0;
  if (hasMedia) qualityScore += post.type === 'video' ? 10 : 8;
  if (contentLen >= 40 && contentLen <= 800) qualityScore += 8;
  if (post.authorVerified) qualityScore += 4;

  // 7. New creator opportunity boost (gives smaller creators fair reach)
  const authorFollowers = context.creatorFollowersMap?.[post.authorId];
  const isNewOrSmallCreator =
    authorFollowers !== undefined ? authorFollowers < 25 : likes + comments + shares < 10;
  const creatorFairnessBoost = !isSpammy && !suspiciousLikeRatio && isNewOrSmallCreator ? 14 : 0;

  // 8. Negative feedback penalties
  let negativePenalty = 0;
  postTags.forEach((tag) => {
    const dis = telemetry.dislikedHashtags[tag] || 0;
    if (dis > 0) negativePenalty += Math.min(28, dis * 12);
  });
  const authorDislikes = telemetry.dislikedAuthors[post.authorId] || 0;
  if (authorDislikes > 0) {
    negativePenalty += Math.min(40, authorDislikes * 22);
  }

  // 9. Progressive 4-stage distribution
  const { tier, stageBoost } = evaluateDistributionTier({
    ageHours,
    likes,
    comments,
    shares,
    saves,
    engagementRate,
    suspiciousLikeRatio,
    isSpammy,
  });

  const rawTotal =
    likeScore +
    commentScore +
    shareScore +
    saveScore +
    velocityScore +
    dwellScore +
    recencyScore +
    relevanceScore +
    relationshipScore +
    qualityScore +
    creatorFairnessBoost +
    stageBoost -
    spamPenalty -
    negativePenalty;

  const finalScore = tier === 'throttled' ? Math.min(rawTotal, 10) : rawTotal;

  return {
    post,
    score: Number(finalScore.toFixed(2)),
    tier,
    engagementRate: Number(engagementRate.toFixed(3)),
    spamPenalty,
  };
}

/**
 * Ranks posts for the "For You" smart feed with progressive distribution
 * and a diversity/anti-repetition interleaving pass so no single author floods the feed.
 */
export function rankFeedPosts(input: RankFeedInput): RankedPostResult[] {
  const telemetry = input.telemetry ?? loadFeedTelemetry();
  const hiddenSet = new Set(telemetry.hiddenPostIds);
  const blockedSet = new Set(input.blockedUserIds);

  const eligible = input.posts.filter(
    (p) => !blockedSet.has(p.authorId) && !hiddenSet.has(p.id)
  );

  const scored = eligible
    .map((post) => scoreSinglePost(post, { ...input, telemetry }))
    .sort((a, b) => b.score - a.score);

  // Author diversity / anti-repetition greedy selection
  const remaining = [...scored];
  const diversified: RankedPostResult[] = [];
  const authorCounts = new Map<string, number>();

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestEffectiveScore = -Infinity;
    const prevAuthorId =
      diversified.length > 0 ? diversified[diversified.length - 1].post.authorId : null;

    // Look ahead across top 12 candidates for optimal diversity balance
    const windowSize = Math.min(remaining.length, 12);
    for (let i = 0; i < windowSize; i++) {
      const candidate = remaining[i];
      const priorCount = authorCounts.get(candidate.post.authorId) || 0;
      const backToBackPenalty =
        prevAuthorId && candidate.post.authorId === prevAuthorId ? 30 : 0;
      const diversityPenalty = priorCount * 24 + backToBackPenalty;
      const effectiveScore = candidate.score - diversityPenalty;
      if (effectiveScore > bestEffectiveScore) {
        bestEffectiveScore = effectiveScore;
        bestIdx = i;
      }
    }

    const [chosen] = remaining.splice(bestIdx, 1);
    diversified.push(chosen);
    authorCounts.set(chosen.post.authorId, (authorCounts.get(chosen.post.authorId) || 0) + 1);
  }

  return diversified;
}

/**
 * Ranks Popular / Trending posts using multi-signal quality + velocity + anti-bot protection
 * instead of naive raw likes sorting.
 */
export function rankTrendingPosts(
  posts: Post[],
  blockedUserIds: string[] = [],
  nowMs = Date.now()
): RankedPostResult[] {
  const blockedSet = new Set(blockedUserIds);
  return posts
    .filter((p) => !blockedSet.has(p.authorId))
    .map((post) => {
      const ageHours = getPostAgeHours(post.createdAt, nowMs);
      const likes = Math.max(0, post.likesCount || 0);
      const comments = Math.max(0, post.commentsCount || 0);
      const shares = Math.max(0, post.sharesCount || 0);
      const { effectiveLikes, suspiciousLikeRatio } = computeEffectiveLikes(
        likes,
        comments,
        shares,
        0
      );
      const { penalty: spamPenalty, isSpammy } = computeContentSpamPenalty(post);
      const engagementRate = Math.min(
        1,
        (effectiveLikes + comments * 2.5 + shares * 3) / Math.max(12, likes + comments + shares)
      );
      const { tier } = evaluateDistributionTier({
        ageHours,
        likes,
        comments,
        shares,
        saves: 0,
        engagementRate,
        suspiciousLikeRatio,
        isSpammy,
      });

      const organicScore =
        Math.log1p(effectiveLikes) * 14 +
        Math.log1p(comments) * 26 +
        Math.log1p(shares) * 32;
      const velocityBonus =
        ((comments * 2.5 + shares * 3.5 + effectiveLikes * 0.5) / Math.pow(ageHours + 2, 1.25)) *
        20;
      const recencyDecay = 22 * Math.exp(-ageHours / 36);
      const score =
        tier === 'throttled'
          ? (organicScore + recencyDecay) * 0.2 - spamPenalty
          : organicScore + velocityBonus + recencyDecay - spamPenalty;

      return {
        post,
        score: Number(score.toFixed(2)),
        tier,
        engagementRate: Number(engagementRate.toFixed(3)),
        spamPenalty,
      };
    })
    .sort((a, b) => b.score - a.score);
}
