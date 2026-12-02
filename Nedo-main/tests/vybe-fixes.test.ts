import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeContentSpamPenalty,
  computeEffectiveLikes,
  createEmptyTelemetry,
  evaluateDistributionTier,
  markPostNotInterested,
  rankFeedPosts,
  rankTrendingPosts,
  unmarkPostNotInterested,
  type FeedTelemetryState,
} from '../src/services/feedAlgorithm';
import { translations } from '../src/i18n/translations';
import { filterNotificationsByPrefs } from '../src/services/vybeData';
import { sanitizeExternalUrl, sanitizeMediaUrl } from '../src/utils/imageCompressor';
import type { NotificationItem, Post } from '../src/types/vybe';

function makePost(overrides: Partial<Post> & { id: string }): Post {
  const now = Date.now();
  return {
    authorId: 'author_default',
    authorName: 'Creator',
    authorUsername: 'creator',
    type: 'image',
    content: 'Thoughtful design study exploring warm concrete and natural light in modern spaces.',
    mediaUrls: ['https://example.com/photo.jpg'],
    hashtags: ['design'],
    mentions: [],
    privacy: 'public',
    likesCount: 5,
    commentsCount: 1,
    sharesCount: 0,
    createdAt: new Date(now - 3600 * 1000),
    updatedAt: new Date(now - 3600 * 1000),
    ...overrides,
  };
}

const nowMs = Date.now();

// ---------------------------------------------------------------------------
// 1. Fake-Like / Anti-Bot Dampening & Progressive Distribution Tests
// ---------------------------------------------------------------------------
{
  const fakeSpike = computeEffectiveLikes(500, 0, 0, 0);
  assert.equal(fakeSpike.suspiciousLikeRatio, true, '500 likes with 0 comments/shares/saves must flag suspiciousLikeRatio');
  assert.ok(fakeSpike.effectiveLikes < 25, `Fake spike effectiveLikes should be tightly capped, got ${fakeSpike.effectiveLikes}`);

  const organic = computeEffectiveLikes(40, 6, 3, 2);
  assert.equal(organic.suspiciousLikeRatio, false);
  assert.equal(organic.effectiveLikes, 40);

  const throttledTier = evaluateDistributionTier({
    ageHours: 1,
    likes: 400,
    comments: 0,
    shares: 0,
    saves: 0,
    engagementRate: 0.9,
    suspiciousLikeRatio: true,
    isSpammy: false,
  });
  assert.equal(throttledTier.tier, 'throttled');

  const viralTier = evaluateDistributionTier({
    ageHours: 2,
    likes: 35,
    comments: 6,
    shares: 4,
    saves: 4,
    engagementRate: 0.35,
    suspiciousLikeRatio: false,
    isSpammy: false,
  });
  assert.equal(viralTier.tier, 'viral');
}

// ---------------------------------------------------------------------------
// 2. Spam Detection (Hashtag stuffing, char flood, ALL CAPS)
// ---------------------------------------------------------------------------
{
  const cleanPost = makePost({ id: 'clean', hashtags: ['design', 'architecture'] });
  assert.equal(computeContentSpamPenalty(cleanPost).isSpammy, false);

  const stuffedPost = makePost({
    id: 'spam_tags',
    content: 'BUY NOWWWWWWWWWWW CHECK OUT THESE LINKS https://a.com https://b.com https://c.com',
    hashtags: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'],
  });
  const spamEval = computeContentSpamPenalty(stuffedPost);
  assert.equal(spamEval.isSpammy, true, 'Hashtag stuffing + char flood + multi-link must be flagged spammy');
  assert.ok(spamEval.penalty >= 50);
}

// ---------------------------------------------------------------------------
// 3. Multi-Signal Ranking Beats Raw Likes & Honors Interests/Follows/Dwell
// ---------------------------------------------------------------------------
{
  const botPost = makePost({
    id: 'bot_post',
    authorId: 'bot_user',
    likesCount: 600,
    commentsCount: 0,
    sharesCount: 0,
    hashtags: ['random'],
    createdAt: new Date(nowMs - 2 * 3600 * 1000),
  });

  const organicDiscussion = makePost({
    id: 'organic_post',
    authorId: 'creator_small',
    likesCount: 28,
    commentsCount: 9,
    sharesCount: 5,
    hashtags: ['music', 'synth'],
    createdAt: new Date(nowMs - 2 * 3600 * 1000),
  });

  const followedCreatorPost = makePost({
    id: 'followed_post',
    authorId: 'friend_1',
    likesCount: 14,
    commentsCount: 3,
    sharesCount: 1,
    hashtags: ['photography'],
    createdAt: new Date(nowMs - 1 * 3600 * 1000),
  });

  const telemetry: FeedTelemetryState = {
    ...createEmptyTelemetry(),
    postMetrics: {
      organic_post: { impressions: 2, totalDwellMs: 14000, lastSeenAt: nowMs },
    },
  };

  const ranked = rankFeedPosts({
    posts: [botPost, organicDiscussion, followedCreatorPost],
    viewerUid: 'viewer_1',
    viewerInterests: ['music', 'photography'],
    followingIds: ['friend_1'],
    savedPostIds: ['organic_post'],
    blockedUserIds: [],
    creatorFollowersMap: { creator_small: 8, bot_user: 500, friend_1: 120 },
    telemetry,
    nowMs,
  });

  assert.equal(ranked[0].post.id, 'organic_post', 'High-intent organic discussion + save + dwell + interest match should rank #1');
  assert.equal(ranked[ranked.length - 1].post.id, 'bot_post', 'Bot-like likes-only post must rank last');
  assert.equal(ranked[ranked.length - 1].tier, 'throttled');

  const trending = rankTrendingPosts([botPost, organicDiscussion], [], nowMs);
  assert.equal(trending[0].post.id, 'organic_post', 'Trending ranking must beat likes-only spike');
}

// ---------------------------------------------------------------------------
// 4. Author Diversity & Anti-Repetition
// ---------------------------------------------------------------------------
{
  const floodedPosts: Post[] = [
    makePost({ id: 'a1', authorId: 'author_a', likesCount: 30, commentsCount: 5, sharesCount: 2 }),
    makePost({ id: 'a2', authorId: 'author_a', likesCount: 29, commentsCount: 5, sharesCount: 2 }),
    makePost({ id: 'a3', authorId: 'author_a', likesCount: 28, commentsCount: 5, sharesCount: 2 }),
    makePost({ id: 'b1', authorId: 'author_b', likesCount: 24, commentsCount: 4, sharesCount: 2 }),
    makePost({ id: 'c1', authorId: 'author_c', likesCount: 22, commentsCount: 4, sharesCount: 1 }),
  ];

  const ranked = rankFeedPosts({
    posts: floodedPosts,
    viewerUid: 'viewer_1',
    viewerInterests: [],
    followingIds: [],
    savedPostIds: [],
    blockedUserIds: [],
    nowMs,
  });

  const topThreeAuthors = ranked.slice(0, 3).map((r) => r.post.authorId);
  assert.notEqual(
    topThreeAuthors[0],
    topThreeAuthors[1],
    'Two consecutive posts at the top must not be from the same flooding author'
  );
  assert.ok(new Set(topThreeAuthors).size >= 2, 'Top 3 posts must preserve creator diversity');
}

// ---------------------------------------------------------------------------
// 5. Negative Feedback (Not Interested & Undo) + Telemetry Isolation
// ---------------------------------------------------------------------------
{
  const target = makePost({
    id: 'hide_me',
    authorId: 'noisy_author',
    hashtags: ['crypto', 'hype'],
  });
  const similar = makePost({
    id: 'similar_to_hidden',
    authorId: 'noisy_author',
    hashtags: ['crypto'],
    likesCount: 20,
    commentsCount: 3,
  });
  const unrelated = makePost({
    id: 'unrelated',
    authorId: 'calm_author',
    hashtags: ['design'],
    likesCount: 20,
    commentsCount: 3,
  });

  const afterHide = markPostNotInterested(target);
  assert.ok(afterHide.hiddenPostIds.includes('hide_me'));
  const rankedAfterHide = rankFeedPosts({
    posts: [target, similar, unrelated],
    viewerUid: 'viewer_1',
    followingIds: [],
    savedPostIds: [],
    blockedUserIds: [],
    telemetry: afterHide,
    nowMs,
  });
  assert.equal(rankedAfterHide.some((r) => r.post.id === 'hide_me'), false, 'Hidden post must be excluded');
  assert.equal(rankedAfterHide[0].post.id, 'unrelated', 'Similar author/hashtag post must rank below unrelated post after negative feedback');

  const afterUndo = unmarkPostNotInterested(target);
  assert.equal(afterUndo.hiddenPostIds.includes('hide_me'), false, 'Undo must restore hidden post');
}

// ---------------------------------------------------------------------------
// 6. Bilingual Localization Completeness & Structural Fix Assertions
// ---------------------------------------------------------------------------
{
  const enKeys = Object.keys(translations.en).sort();
  const arKeys = Object.keys(translations.ar).sort();
  assert.deepEqual(enKeys, arKeys, 'English and Arabic translation keys must match 1:1');

  const postCardSrc = fs.readFileSync(path.resolve('src/components/PostCard.tsx'), 'utf8');
  assert.ok(postCardSrc.includes('object-contain'), 'PostCard must render images with object-contain');
  assert.ok(postCardSrc.includes('subscribePostComments'), 'PostCard must subscribe to post comments');
  assert.ok(postCardSrc.includes('deletePostComment'), 'PostCard must allow deleting own comments');

  const profileSrc = fs.readFileSync(path.resolve('src/components/ProfileViews.tsx'), 'utf8');
  assert.ok(profileSrc.includes('object-contain'), 'ProfileViews must render cover photo with object-contain');
  assert.ok(profileSrc.includes('fetchUsersByIds'), 'FollowersFollowingView must fetch missing users from Firestore');
  assert.ok(profileSrc.includes('noFollowersYet') && profileSrc.includes('noFollowingYet'), 'FollowersFollowingView must render localized empty states');

  const rulesSrc = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  assert.ok(
    rulesSrc.includes('resource.data.followerId is string') && rulesSrc.includes('resource.data.followingId is string'),
    'firestore.rules /follows allow list must support viewing followers/following on other profiles'
  );

  const vybeDataSrc = fs.readFileSync(path.resolve('src/services/vybeData.ts'), 'utf8');
  assert.ok(vybeDataSrc.includes('runTransaction('), 'vybeData.ts must use Firestore runTransaction for concurrent count updates');

  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('pendingFollowUidsRef'), 'App.tsx must guard concurrent follow/unfollow clicks per user');

  assert.ok(postCardSrc.includes('likingRef'), 'PostCard must guard concurrent like/unlike clicks');

  // Simulate corrupted window.localStorage returning invalid / null JSON
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: () => 'null',
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    },
  };
  try {
    const { loadFeedTelemetry, recordPostImpression } = await import('../src/services/feedAlgorithm');
    const loaded = loadFeedTelemetry();
    assert.deepEqual(loaded, createEmptyTelemetry(), 'Corrupted null JSON in localStorage must fall back cleanly');
    const recorded = recordPostImpression('test_post');
    assert.equal(recorded.postMetrics.test_post.impressions, 1, 'Storage write failure must not crash recordPostImpression');
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
}

// ---------------------------------------------------------------------------
// 7. Super Admin Security, RBAC, Audit Logs & Smart Notifications
// ---------------------------------------------------------------------------
{
  const firebaseSrc = fs.readFileSync(path.resolve('src/lib/firebase.ts'), 'utf8');
  assert.equal(
    firebaseSrc.includes('BOOTSTRAP_ADMIN_EMAIL'),
    false,
    'firebase.ts must NOT hardcode BOOTSTRAP_ADMIN_EMAIL'
  );
  assert.equal(
    firebaseSrc.includes('VITE_SUPER_ADMIN_UID'),
    false,
    'firebase.ts must NOT rely on client VITE_SUPER_ADMIN_UID as a security boundary'
  );

  const envExampleSrc = fs.readFileSync(path.resolve('.env.example'), 'utf8');
  assert.equal(
    envExampleSrc.includes('VITE_SUPER_ADMIN_UID'),
    false,
    '.env.example must NOT expose VITE_SUPER_ADMIN_UID as an empty client bootstrap variable'
  );

  const rulesSrc = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  assert.equal(
    rulesSrc.includes('isBootstrapAdmin'),
    false,
    'firestore.rules must NOT contain hardcoded email auto-promotion'
  );
  assert.ok(rulesSrc.includes('function isSuperAdmin()'), 'firestore.rules must define isSuperAdmin()');
  assert.ok(rulesSrc.includes('function hasPermission(perm)'), 'firestore.rules must define hasPermission(perm)');
  assert.ok(rulesSrc.includes('match /system/{docId}'), 'firestore.rules must protect /system/authority');
  assert.ok(
    rulesSrc.includes('allow list, create, update, delete: if false;'),
    'firestore.rules /system/authority must deny all client writes'
  );
  assert.ok(
    rulesSrc.includes("allow list: if hasPermission('view_audit_logs');"),
    'firestore.rules /audit_logs allow list must require view_audit_logs permission'
  );
  assert.ok(rulesSrc.includes('match /audit_logs/{logId}'), 'firestore.rules must include immutable audit_logs');
  assert.ok(rulesSrc.includes('match /verification_requests/{requestId}'), 'firestore.rules must include verification_requests');
  assert.ok(rulesSrc.includes('match /appeals/{appealId}'), 'firestore.rules must include appeals');

  const sampleNotifs: NotificationItem[] = [
    { id: 'n1', recipientId: 'u1', actorId: 'u2', type: 'like', message: 'Liked', read: false, createdAt: nowMs },
    { id: 'n2', recipientId: 'u1', actorId: 'u2', type: 'follow', message: 'Followed', read: false, createdAt: nowMs },
    { id: 'n3', recipientId: 'u1', actorId: 'admin', type: 'verification', message: 'Verified', read: false, createdAt: nowMs },
    { id: 'n4', recipientId: 'u1', actorId: 'admin', type: 'appeal', message: 'Appeal', read: false, createdAt: nowMs },
  ];
  const filteredNotifs = filterNotificationsByPrefs(sampleNotifs, {
    follows: true,
    likes: false,
    comments: true,
    mentions: true,
    messages: true,
    community: true,
  });
  assert.deepEqual(
    filteredNotifs.map((n) => n.id),
    ['n2', 'n3', 'n4'],
    'Smart notification filter must hide muted like notifications while keeping critical verification/appeal alerts'
  );
}

// ---------------------------------------------------------------------------
// 8. URL Sanitization, Profile Hooks/Visibility, Comment Ordering & Auth Guards
// ---------------------------------------------------------------------------
{
  assert.equal(sanitizeMediaUrl('https://cdn.example.com/pic.jpg'), 'https://cdn.example.com/pic.jpg');
  assert.equal(sanitizeMediaUrl('http://localhost:3000/img.png'), 'http://localhost:3000/img.png');
  assert.equal(sanitizeMediaUrl('/assets/hero.png'), '/assets/hero.png');
  assert.equal(sanitizeMediaUrl('data:image/jpeg;base64,abc123=='), 'data:image/jpeg;base64,abc123==');
  assert.equal(
    sanitizeMediaUrl('data:image/webp;charset=utf-8;base64,abc\n123=='),
    'data:image/webp;base64,abc123=='
  );
  assert.equal(sanitizeMediaUrl('data:image/avif;base64,AAAA'), 'data:image/avif;base64,AAAA');
  assert.equal(sanitizeMediaUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeMediaUrl('//evil.example.com/xss.png'), '');
  assert.equal(sanitizeMediaUrl('data:image/svg+xml;base64,PHN2Zz4='), '');

  assert.equal(sanitizeExternalUrl('//evil.example.com/redirect'), '#');
  assert.equal(sanitizeExternalUrl('javascript:void(0)'), '#');
  assert.equal(sanitizeExternalUrl('https://vybe.app/about'), 'https://vybe.app/about');

  const profileSrc = fs.readFileSync(path.resolve('src/components/ProfileViews.tsx'), 'utf8');
  const creatorStatsIdx = profileSrc.indexOf('const creatorStats = useMemo');
  const savedMergedIdx = profileSrc.indexOf('const savedPostsMerged = useMemo');
  const loadingReturnIdx = profileSrc.lastIndexOf('if (profileLoading)');
  assert.ok(creatorStatsIdx > 0 && loadingReturnIdx > 0, 'UserProfileView must define creatorStats and profileLoading guard');
  assert.ok(
    creatorStatsIdx < loadingReturnIdx && savedMergedIdx < loadingReturnIdx,
    'UserProfileView hooks (creatorStats, savedPostsMerged) must execute before early returns'
  );
  assert.ok(
    profileSrc.includes('isPrivateAccount') && profileSrc.includes('privateAccountTitle'),
    'UserProfileView and FollowersFollowingView must enforce isPrivateAccount visibility UI'
  );
  assert.ok(
    profileSrc.includes('canSubscribeTargetPosts') && profileSrc.includes('AmbientImageBackdrop'),
    'UserProfileView must gate private posts subscription and use AmbientImageBackdrop'
  );

  const mediaSrc = fs.readFileSync(path.resolve('src/components/MediaImage.tsx'), 'utf8');
  assert.ok(
    mediaSrc.includes('AmbientImageBackdrop') && mediaSrc.includes('aspect-square rounded-full overflow-hidden'),
    'MediaImage must export AmbientImageBackdrop and enforce circular aspect-square UserAvatar framing'
  );

  const vybeDataSrc = fs.readFileSync(path.resolve('src/services/vybeData.ts'), 'utf8');
  assert.ok(
    vybeDataSrc.includes("where('privacy', '==', 'public')") && vybeDataSrc.includes('buildUserPostsQuery'),
    'vybeData.ts must scope non-owner profile post queries to public privacy'
  );
  assert.ok(
    vybeDataSrc.includes('buildUserPostsFallbackQuery') && vybeDataSrc.includes('isIndexOrPreconditionError'),
    'vybeData.ts must provide index-free fallback queries for profile posts and comments'
  );
  assert.ok(
    vybeDataSrc.includes('getUserByUsername') && vybeDataSrc.includes('getPostById'),
    'vybeData.ts must expose getUserByUsername and getPostById for deep-linked profiles and posts'
  );
  assert.equal(
    vybeDataSrc.includes('photoURL.slice(0, 200000)'),
    false,
    'updateUserPublicProfile must validate length without slicing/corrupting photoURL'
  );
  assert.ok(
    vybeDataSrc.includes('cleanPayload') && vybeDataSrc.includes('updates.photoURL !== undefined'),
    'updateUserPublicProfile must strip undefined fields before updateDoc'
  );
  assert.ok(
    vybeDataSrc.includes("orderBy('createdAt', 'desc')") && vybeDataSrc.includes('.reverse()'),
    'Comment queries must fetch newest 100 descending and reverse to chronological order so comment #101+ is never dropped'
  );

  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    appSrc.includes('requestHydrateUsers') && appSrc.includes('post_details') && appSrc.includes("params.get('post')"),
    'App.tsx must hydrate referenced user profiles and support ?post/?u/?uid deep links'
  );

  const rulesSrc = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  assert.ok(
    rulesSrc.includes("!('isSuspended' in get(/databases/$(database)/documents/users/$(request.auth.uid)).data)"),
    'firestore.rules isNotSuspended() must allow legacy/mobile user docs without isSuspended field'
  );

  const settingsSrc = fs.readFileSync(path.resolve('src/components/SettingsAndSafetyViews.tsx'), 'utf8');
  assert.ok(
    settingsSrc.includes('updateUserPublicProfile(profile.uid, { isPrivateAccount: next.privateAccount })'),
    'PrivacySettingsView must mirror privateAccount toggle onto public user profile'
  );

  const authSrc = fs.readFileSync(path.resolve('src/context/AuthContext.tsx'), 'utf8');
  assert.ok(
    authSrc.includes('pendingSignupExtraRef') && authSrc.includes('inFlightBootstrapRef'),
    'AuthContext must prevent signup/auth-listener race conditions'
  );

  const indexesSrc = fs.readFileSync(path.resolve('firestore.indexes.json'), 'utf8');
  assert.ok(
    indexesSrc.includes('"fieldPath": "authorId"') &&
      indexesSrc.includes('"fieldPath": "privacy"') &&
      indexesSrc.includes('"fieldPath": "createdAt"'),
    'firestore.indexes.json must include composite index (authorId, privacy, createdAt) on posts'
  );
}

// ---------------------------------------------------------------------------
// 9. Direct Messaging Workflow, Security Rules & UI State Safeguards
// ---------------------------------------------------------------------------
{
  const rulesSrc = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  assert.ok(
    rulesSrc.includes('isValidConversationId') &&
      rulesSrc.includes('resource == null && isNotSuspended()') &&
      rulesSrc.includes('data.participantIds[0] != data.participantIds[1]') &&
      rulesSrc.includes('resource.data.followerId is string ||'),
    'firestore.rules must allow safe existence checks on non-existent 1-to-1 conversations, forbid self-chats, and permit single-field follows list queries'
  );

  const vybeDataSrc = fs.readFileSync(path.resolve('src/services/vybeData.ts'), 'utf8');
  assert.ok(
    vybeDataSrc.includes('getConversationById') &&
      vybeDataSrc.includes('buildParticipantSummaryEntry') &&
      vybeDataSrc.includes('subscribeFallback'),
    'vybeData.ts must expose getConversationById, normalize participantSummary, and provide index-free messaging subscription fallbacks'
  );

  const profileSrc = fs.readFileSync(path.resolve('src/components/ProfileViews.tsx'), 'utf8');
  assert.ok(
    profileSrc.includes('messagingBusy') && profileSrc.includes('messageError'),
    'UserProfileView Messages button must surface loading and error feedback instead of silently failing'
  );

  const messagesSrc = fs.readFileSync(path.resolve('src/components/MessagesView.tsx'), 'utf8');
  assert.ok(
    messagesSrc.includes('getConversationById') &&
      messagesSrc.includes('conversationsLoading') &&
      messagesSrc.includes('conversationsError') &&
      messagesSrc.includes('startConversationPrompt'),
    'MessagesView must resolve active conversations directly and render loading, error, and empty states'
  );

  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    appSrc.includes('conversationLaunchNonce') && appSrc.includes('messageStartError'),
    'App.tsx must track conversationLaunchNonce and handle openMessageWithUser errors cleanly'
  );
}

console.log('PASS: All smart feed algorithm, anti-bot/spam, diversity, localization, RBAC security, profile/comment, messaging, and UI/data structural checks passed.');
