import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AdminPermission,
  AdminRecord,
  AdminRole,
  Advertisement,
  AppSettings,
  AuditLogEntry,
  BlockRecord,
  Community,
  CommunityMember,
  ContentAppeal,
  Conversation,
  DirectMessage,
  FollowRecord,
  FollowerPostIndex,
  MarketplaceProduct,
  NotificationItem,
  NotificationPrefs,
  NotificationType,
  Post,
  PostComment,
  PostPrivacy,
  PostType,
  ReportItem,
  UserPrivate,
  UserPublic,
  VerificationRequest,
} from '../types/vybe';
import { extractHashtags, extractMentions } from '../utils/imageCompressor';

function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

function makeSlug(name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return clean.length >= 2 ? clean : `community-${Date.now().toString(36)}`;
}

function getTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : 0;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'string') {
    const ms = Date.parse(ts);
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof ts === 'object') {
    const obj = ts as { toMillis?: () => number; toDate?: () => Date; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.toDate === 'function') return obj.toDate().getTime();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

function isIndexOrPreconditionError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return code === 'failed-precondition' || msg.includes('requires an index') || msg.includes('index');
}

// ---------------------------------------------------------------------------
// Users & Profiles
// ---------------------------------------------------------------------------
export async function getUserPublic(uid: string): Promise<UserPublic | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? ({ uid: snap.id, ...snap.data() } as UserPublic) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function isUsernameAvailable(username: string, currentUid?: string): Promise<boolean> {
  const clean = username.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_.]/g, '').slice(0, 30);
  if (clean.length < 3) return false;
  const reservation = await getDoc(doc(db, 'usernames', clean));
  return !reservation.exists() || reservation.data().uid === currentUid;
}

export async function getUserByUsername(username: string): Promise<UserPublic | null> {
  const clean = username
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 30);
  if (clean.length < 3) return null;
  try {
    const q = query(
      collection(db, 'users'),
      where('username', '==', clean),
      where('isSuspended', '==', false),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const d = snap.docs[0];
      return { uid: d.id, ...d.data() } as UserPublic;
    }
  } catch {
    // Fallback below without isSuspended filter in case of legacy doc or index requirement
  }
  try {
    const fallbackQ = query(
      collection(db, 'users'),
      where('username', '==', clean),
      limit(1)
    );
    const snap = await getDocs(fallbackQ);
    if (!snap.empty) {
      const d = snap.docs[0];
      return { uid: d.id, ...d.data() } as UserPublic;
    }
  } catch {
    return null;
  }
  return null;
}

export async function getUserPrivate(uid: string): Promise<UserPrivate | null> {
  const path = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    return snap.exists() ? (snap.data() as UserPrivate) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeUserPublic(
  uid: string,
  onData: (user: UserPublic | null) => void,
  onError?: (err: unknown) => void
): () => void {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? ({ uid: snap.id, ...snap.data() } as UserPublic) : null);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function listActiveUsers(max = 30): Promise<UserPublic[]> {
  const path = 'users';
  try {
    const q = query(
      collection(db, 'users'),
      where('isSuspended', '==', false),
      limit(max)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ uid: d.id, ...d.data() } as UserPublic));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeActiveUsers(
  onData: (users: UserPublic[]) => void,
  max = 100
): () => void {
  const q = query(
    collection(db, 'users'),
    where('isSuspended', '==', false),
    limit(max)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ uid: d.id, ...d.data() } as UserPublic)));
    },
    (err) => {
      console.warn('Active users subscription error:', err);
    }
  );
}

export async function fetchUsersByIds(uids: string[]): Promise<UserPublic[]> {
  const uniqueIds = Array.from(new Set(uids.filter((id) => typeof id === 'string' && id.trim().length > 0)));
  if (uniqueIds.length === 0) return [];
  const results = await Promise.all(
    uniqueIds.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, 'users', uid));
        return snap.exists() ? ({ uid: snap.id, ...snap.data() } as UserPublic) : null;
      } catch {
        return null;
      }
    })
  );
  return results.filter((u): u is UserPublic => u !== null);
}

export async function updateUserPublicProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserPublic,
      | 'username'
      | 'displayName'
      | 'photoURL'
      | 'coverURL'
      | 'bio'
      | 'country'
      | 'interests'
      | 'isPrivateAccount'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  const cleanPayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.displayName !== undefined) {
    const cleanName = updates.displayName.trim().slice(0, 60);
    if (!cleanName) {
      throw new Error('Display name cannot be empty.');
    }
    cleanPayload.displayName = cleanName;
  }

  if (updates.username !== undefined) {
    const cleanUser = updates.username
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/[^a-z0-9_.]/g, '')
      .slice(0, 30);
    if (cleanUser.length < 3) {
      throw new Error('Username must be at least 3 characters (letters, numbers, _, .).');
    }
    cleanPayload.username = cleanUser;
  }

  if (updates.bio !== undefined) {
    cleanPayload.bio = updates.bio.trim().slice(0, 300);
  }

  if (updates.country !== undefined) {
    cleanPayload.country = updates.country.trim().slice(0, 64);
  }

  if (updates.interests !== undefined) {
    cleanPayload.interests = updates.interests
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);
  }

  if (updates.photoURL !== undefined) {
    const cleanPhoto = updates.photoURL.trim();
    if (cleanPhoto.length > 200000) {
      throw new Error('Profile photo exceeds the 200 KB size limit. Please choose a smaller image.');
    }
    cleanPayload.photoURL = cleanPhoto;
  }

  if (updates.coverURL !== undefined) {
    const cleanCover = updates.coverURL.trim();
    if (cleanCover.length > 250000) {
      throw new Error('Cover photo exceeds the 250 KB size limit. Please choose a smaller image.');
    }
    cleanPayload.coverURL = cleanCover;
  }

  if (typeof updates.isPrivateAccount === 'boolean') {
    cleanPayload.isPrivateAccount = updates.isPrivateAccount;
  }

  try {
    if (typeof cleanPayload.username === 'string') {
      const userRef = doc(db, 'users', uid), nextHandle = cleanPayload.username as string;
      const nextRef = doc(db, 'usernames', nextHandle);
      await runTransaction(db, async (tx) => {
        const [userSnap, nextSnap] = await Promise.all([tx.get(userRef), tx.get(nextRef)]);
        if (!userSnap.exists()) throw new Error('Profile not found.');
        const previousHandle = String(userSnap.data().username || '').toLowerCase();
        if (previousHandle !== nextHandle) {
          const oldRef = previousHandle ? doc(db, 'usernames', previousHandle) : null;
          const oldSnap = oldRef ? await tx.get(oldRef) : null;
          if (nextSnap.exists() && nextSnap.data().uid !== uid) throw new Error('usernameTaken');
          if (!nextSnap.exists()) tx.set(nextRef, { uid, createdAt: serverTimestamp() });
          if (oldRef && oldSnap?.exists() && oldSnap.data().uid === uid) tx.delete(oldRef);
        }
        tx.update(userRef, cleanPayload);
      });
    } else await updateDoc(doc(db, 'users', uid), cleanPayload);
  } catch (err) {
    if (err instanceof Error && err.message === 'usernameTaken') throw err;
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserPrivateSettings(
  uid: string,
  updates: Partial<Omit<UserPrivate, 'uid' | 'subscriptionTier' | 'updatedAt'>>
): Promise<void> {
  const path = `users/${uid}/private/info`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Blocking
// ---------------------------------------------------------------------------
export async function isPairBlocked(uidA: string, uidB: string): Promise<boolean> {
  if (!uidA || !uidB || uidA === uidB) return false;
  try {
    const [ab, ba] = await Promise.all([
      getDoc(doc(db, 'blocks', `${uidA}_${uidB}`)).catch(() => null),
      getDoc(doc(db, 'blocks', `${uidB}_${uidA}`)).catch(() => null),
    ]);
    return Boolean(ab?.exists() || ba?.exists());
  } catch {
    return false;
  }
}

export async function toggleUserBlock(
  myUid: string,
  targetUid: string,
  currentBlockedIds: string[],
  currentlyBlocked: boolean
): Promise<boolean> {
  if (!myUid || !targetUid || myUid === targetUid) {
    throw new Error('Cannot block your own account.');
  }
  const blockId = `${myUid}_${targetUid}`;
  const path = `blocks/${blockId}`;
  const nextBlockedIds = currentlyBlocked
    ? currentBlockedIds.filter((id) => id !== targetUid)
    : Array.from(new Set([...currentBlockedIds, targetUid])).slice(0, 200);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', myUid, 'private', 'info'), {
      blockedUserIds: nextBlockedIds,
      updatedAt: serverTimestamp(),
    });
    if (currentlyBlocked) {
      batch.delete(doc(db, 'blocks', blockId));
    } else {
      batch.set(doc(db, 'blocks', blockId), {
        blockerId: myUid,
        blockedId: targetUid,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return !currentlyBlocked;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeUserBlocks(
  myUid: string,
  onData: (data: { blockedByMeIds: string[]; blockedMeIds: string[] }) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!myUid) {
    onData({ blockedByMeIds: [], blockedMeIds: [] });
    return () => {};
  }
  let blockedByMeIds: string[] = [];
  let blockedMeIds: string[] = [];
  const emit = () => {
    onData({ blockedByMeIds, blockedMeIds });
  };

  const unsubOut = onSnapshot(
    query(collection(db, 'blocks'), where('blockerId', '==', myUid), limit(200)),
    (snap) => {
      blockedByMeIds = snap.docs
        .map((d) => (d.data() as BlockRecord).blockedId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0);
      emit();
    },
    (err) => {
      if (onError) onError(err);
    }
  );

  const unsubIn = onSnapshot(
    query(collection(db, 'blocks'), where('blockedId', '==', myUid), limit(200)),
    (snap) => {
      blockedMeIds = snap.docs
        .map((d) => (d.data() as BlockRecord).blockerId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0);
      emit();
    },
    (err) => {
      if (onError) onError(err);
    }
  );

  return () => {
    unsubOut();
    unsubIn();
  };
}

export async function ensureLegacyBlocksSynced(
  myUid: string,
  legacyBlockedIds: string[]
): Promise<void> {
  if (!myUid || !Array.isArray(legacyBlockedIds) || legacyBlockedIds.length === 0) return;
  const uniqueIds = Array.from(new Set(legacyBlockedIds.filter((id) => id && id !== myUid)));
  await Promise.all(
    uniqueIds.map(async (targetUid) => {
      try {
        const ref = doc(db, 'blocks', `${myUid}_${targetUid}`);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            blockerId: myUid,
            blockedId: targetUid,
            createdAt: serverTimestamp(),
          });
        }
      } catch {
        // Ignore if already exists or unavailable
      }
    })
  );
}

// ---------------------------------------------------------------------------
// Follows
// ---------------------------------------------------------------------------
export async function toggleFollowUser(
  follower: UserPublic,
  target: UserPublic,
  currentlyFollowing: boolean
): Promise<boolean> {
  const followId = `${follower.uid}_${target.uid}`;
  const path = `follows/${followId}`;
  const followRef = doc(db, 'follows', followId);
  const targetRef = doc(db, 'users', target.uid);
  const followerRef = doc(db, 'users', follower.uid);
  const blockOutRef = doc(db, 'blocks', `${follower.uid}_${target.uid}`);
  const blockInRef = doc(db, 'blocks', `${target.uid}_${follower.uid}`);
  try {
    const nowFollowing = await runTransaction(db, async (tx) => {
      const [followSnap, targetSnap, followerSnap, blockOutSnap, blockInSnap] = await Promise.all([
        tx.get(followRef),
        tx.get(targetRef),
        tx.get(followerRef),
        tx.get(blockOutRef),
        tx.get(blockInRef),
      ]);

      if (!currentlyFollowing && (blockOutSnap.exists() || blockInSnap.exists())) {
        throw new Error('You cannot follow this account because blocking is active.');
      }

      const currentTargetFollowers = targetSnap.exists()
        ? Number(targetSnap.data().followersCount ?? 0)
        : Number(target.followersCount ?? 0);
      const currentFollowerFollowing = followerSnap.exists()
        ? Number(followerSnap.data().followingCount ?? 0)
        : Number(follower.followingCount ?? 0);

      if (currentlyFollowing) {
        if (!followSnap.exists()) {
          return false;
        }
        tx.delete(followRef);
        if (targetSnap.exists() && currentTargetFollowers > 0) {
          tx.update(targetRef, {
            followersCount: currentTargetFollowers - 1,
            updatedAt: serverTimestamp(),
          });
        }
        if (followerSnap.exists() && currentFollowerFollowing > 0) {
          tx.update(followerRef, {
            followingCount: currentFollowerFollowing - 1,
            updatedAt: serverTimestamp(),
          });
        }
        return false;
      } else {
        if (followSnap.exists()) {
          return true;
        }
        tx.set(followRef, {
          followerId: follower.uid,
          followingId: target.uid,
          createdAt: serverTimestamp(),
        });
        if (targetSnap.exists()) {
          tx.update(targetRef, {
            followersCount: currentTargetFollowers + 1,
            updatedAt: serverTimestamp(),
          });
        }
        if (followerSnap.exists()) {
          tx.update(followerRef, {
            followingCount: currentFollowerFollowing + 1,
            updatedAt: serverTimestamp(),
          });
        }
        return true;
      }
    });

    if (nowFollowing && !currentlyFollowing) {
      await createNotification({
        recipientId: target.uid,
        actor: follower,
        type: 'follow',
        targetId: follower.uid,
        message: `${follower.displayName} started following you.`,
      }).catch(() => {});
    }
    return nowFollowing;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function getFollowingIds(uid: string): Promise<string[]> {
  if (!uid) return [];
  const path = 'follows';
  try {
    const q = query(
      collection(db, 'follows'),
      where('followerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => (d.data() as FollowRecord).followingId)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getFollowerIds(uid: string): Promise<string[]> {
  if (!uid) return [];
  const path = 'follows';
  try {
    const q = query(
      collection(db, 'follows'),
      where('followingId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => (d.data() as FollowRecord).followerId)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// Posts, Likes & Comments
// ---------------------------------------------------------------------------
export async function getPostById(postId: string): Promise<Post | null> {
  const path = `posts/${postId}`;
  try {
    const snap = await getDoc(doc(db, 'posts', postId));
    return snap.exists() ? ({ id: snap.id, ...snap.data() } as Post) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribePublicPosts(
  onData: (posts: Post[]) => void,
  max = 40
): () => void {
  const path = 'posts';
  const q = query(
    collection(db, 'posts'),
    where('privacy', '==', 'public'),
    orderBy('createdAt', 'desc'),
    limit(max)
  );
  let disposed = false;
  let activeUnsub: () => void = () => {};

  activeUnsub = onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Post)));
    },
    (err) => {
      if (isIndexOrPreconditionError(err) && !disposed) {
        const fallbackQ = query(
          collection(db, 'posts'),
          where('privacy', '==', 'public'),
          limit(Math.max(max, 80))
        );
        activeUnsub = onSnapshot(
          fallbackQ,
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...d.data() } as Post))
              .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
              .slice(0, max);
            onData(list);
          },
          (fallbackErr) => {
            handleFirestoreError(fallbackErr, OperationType.LIST, path);
          }
        );
        return;
      }
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );

  return () => {
    disposed = true;
    activeUnsub();
  };
}

function buildUserPostsQuery(
  uid: string,
  options?: number | { max?: number; includeAll?: boolean }
) {
  const max = typeof options === 'number' ? options : options?.max ?? 30;
  const includeAll = typeof options === 'object' && Boolean(options?.includeAll);
  if (includeAll) {
    return query(
      collection(db, 'posts'),
      where('authorId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(max)
    );
  }
  return query(
    collection(db, 'posts'),
    where('authorId', '==', uid),
    where('privacy', '==', 'public'),
    orderBy('createdAt', 'desc'),
    limit(max)
  );
}

function buildUserPostsFallbackQuery(
  uid: string,
  options?: number | { max?: number; includeAll?: boolean }
) {
  const max = typeof options === 'number' ? options : options?.max ?? 30;
  const fetchLimit = Math.max(max, 80);
  const includeAll = typeof options === 'object' && Boolean(options?.includeAll);
  if (includeAll) {
    return query(
      collection(db, 'posts'),
      where('authorId', '==', uid),
      limit(fetchLimit)
    );
  }
  return query(
    collection(db, 'posts'),
    where('authorId', '==', uid),
    where('privacy', '==', 'public'),
    limit(fetchLimit)
  );
}

export async function fetchUserPosts(
  uid: string,
  options?: number | { max?: number; includeAll?: boolean }
): Promise<Post[]> {
  const path = 'posts';
  const max = typeof options === 'number' ? options : options?.max ?? 30;
  try {
    const q = buildUserPostsQuery(uid, options);
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Post));
  } catch (err) {
    if (isIndexOrPreconditionError(err)) {
      try {
        const fallbackSnap = await getDocs(buildUserPostsFallbackQuery(uid, options));
        return fallbackSnap.docs
          .map((d) => ({ id: d.id, ...d.data() } as Post))
          .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
          .slice(0, max);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeUserPosts(
  uid: string,
  options: { max?: number; includeAll?: boolean },
  onData: (posts: Post[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const max = options.max ?? 30;
  const q = buildUserPostsQuery(uid, options);
  let disposed = false;
  let activeUnsub: () => void = () => {};

  activeUnsub = onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Post)));
    },
    (err) => {
      if (isIndexOrPreconditionError(err) && !disposed) {
        const fallbackQ = buildUserPostsFallbackQuery(uid, options);
        activeUnsub = onSnapshot(
          fallbackQ,
          (snap) => {
            const sorted = snap.docs
              .map((d) => ({ id: d.id, ...d.data() } as Post))
              .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
              .slice(0, max);
            onData(sorted);
          },
          (fallbackErr) => {
            if (onError) onError(fallbackErr);
          }
        );
        return;
      }
      if (onError) onError(err);
    }
  );

  return () => {
    disposed = true;
    activeUnsub();
  };
}

export async function fetchFollowerPostsForUser(
  authorId: string,
  max = 30
): Promise<Post[]> {
  if (!authorId) return [];
  try {
    let entries: FollowerPostIndex[] = [];
    try {
      const snap = await getDocs(
        query(
          collection(db, 'users', authorId, 'follower_posts'),
          orderBy('createdAt', 'desc'),
          limit(max)
        )
      );
      entries = snap.docs.map((d) => d.data() as FollowerPostIndex);
    } catch (err) {
      if (isIndexOrPreconditionError(err)) {
        const fallbackSnap = await getDocs(
          query(collection(db, 'users', authorId, 'follower_posts'), limit(Math.max(max, 60)))
        );
        entries = fallbackSnap.docs
          .map((d) => d.data() as FollowerPostIndex)
          .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
          .slice(0, max);
      } else {
        throw err;
      }
    }

    const hydrated = await Promise.all(
      entries.map(async (entry) => {
        try {
          return await getPostById(entry.postId);
        } catch {
          return null;
        }
      })
    );
    return hydrated.filter((p): p is Post => p !== null);
  } catch {
    return [];
  }
}

export function subscribeFollowerPostsForUser(
  authorId: string,
  max: number,
  onData: (posts: Post[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!authorId) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'users', authorId, 'follower_posts'),
    orderBy('createdAt', 'desc'),
    limit(max)
  );
  let disposed = false;
  let seq = 0;
  let activeUnsub: () => void = () => {};

  const hydrateEntries = async (entries: FollowerPostIndex[]) => {
    const currentSeq = ++seq;
    const hydrated = await Promise.all(
      entries.map(async (entry) => {
        try {
          return await getPostById(entry.postId);
        } catch {
          return null;
        }
      })
    );
    if (!disposed && currentSeq === seq) {
      onData(hydrated.filter((p): p is Post => p !== null));
    }
  };

  activeUnsub = onSnapshot(
    q,
    (snap) => {
      const entries = snap.docs.map((d) => d.data() as FollowerPostIndex);
      void hydrateEntries(entries);
    },
    (err) => {
      if (isIndexOrPreconditionError(err) && !disposed) {
        const fallbackQ = query(
          collection(db, 'users', authorId, 'follower_posts'),
          limit(Math.max(max, 60))
        );
        activeUnsub = onSnapshot(
          fallbackQ,
          (snap) => {
            const entries = snap.docs
              .map((d) => d.data() as FollowerPostIndex)
              .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
              .slice(0, max);
            void hydrateEntries(entries);
          },
          (fallbackErr) => {
            if (onError) onError(fallbackErr);
          }
        );
        return;
      }
      if (onError) onError(err);
    }
  );

  return () => {
    disposed = true;
    activeUnsub();
  };
}

export async function fetchFollowerFeedPosts(
  followingIds: string[],
  myUid: string,
  blockedIds: string[] = [],
  maxPerAuthor = 15
): Promise<Post[]> {
  const blockedSet = new Set(blockedIds);
  const targetAuthors = Array.from(
    new Set(followingIds.filter((id) => id && id !== myUid && !blockedSet.has(id)))
  ).slice(0, 25);
  if (targetAuthors.length === 0) return [];
  const perAuthor = await Promise.all(
    targetAuthors.map((authorId) => fetchFollowerPostsForUser(authorId, maxPerAuthor))
  );
  return perAuthor
    .flat()
    .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
}

export async function createPost(params: {
  author: UserPublic;
  type: PostType;
  content: string;
  mediaUrls?: string[];
  privacy: PostPrivacy;
  communityId?: string;
}): Promise<string> {
  const postId = makeId('post');
  const path = `posts/${postId}`;
  const hashtags = extractHashtags(params.content);
  const mentions = extractMentions(params.content);
  const safeUsername =
    params.author.username && params.author.username.trim().length >= 3
      ? params.author.username.trim().slice(0, 30)
      : `user_${params.author.uid.slice(0, 8)}`;
  const safeName =
    params.author.displayName && params.author.displayName.trim().length >= 1
      ? params.author.displayName.trim().slice(0, 60)
      : safeUsername;
  const postRef = doc(db, 'posts', postId);
  const userRef = doc(db, 'users', params.author.uid);
  const followerIndexRef = doc(db, 'users', params.author.uid, 'follower_posts', postId);
  try {
    const payload: Record<string, unknown> = {
      authorId: params.author.uid,
      authorName: safeName,
      authorUsername: safeUsername,
      authorVerified: Boolean(params.author.isVerified),
      type: params.type,
      content: params.content.slice(0, 2000),
      mediaUrls: (params.mediaUrls || []).slice(0, 6),
      hashtags,
      mentions,
      privacy: params.privacy,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      isSponsored: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.author.photoURL && params.author.photoURL.length <= 200000) {
      payload.authorPhoto = params.author.photoURL;
    }
    if (params.communityId) payload.communityId = params.communityId;

    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      tx.set(postRef, payload);
      if (params.privacy === 'followers') {
        tx.set(followerIndexRef, {
          postId,
          authorId: params.author.uid,
          privacy: 'followers',
          createdAt: serverTimestamp(),
        });
      }
      if (userSnap.exists()) {
        const currentPosts = Number(userSnap.data().postsCount ?? 0);
        tx.update(userRef, {
          postsCount: currentPosts + 1,
          lastPostId: postId,
          updatedAt: serverTimestamp(),
        });
      }
    });
    return postId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePost(
  postId: string,
  updates: { content: string; privacy: PostPrivacy; mediaUrls?: string[] }
): Promise<void> {
  const path = `posts/${postId}`;
  const postRef = doc(db, 'posts', postId);
  try {
    await runTransaction(db, async (tx) => {
      const postSnap = await tx.get(postRef);
      if (!postSnap.exists()) {
        throw new Error('Post no longer exists.');
      }
      const authorId = String(postSnap.data().authorId || '');
      const followerIndexRef = authorId
        ? doc(db, 'users', authorId, 'follower_posts', postId)
        : null;
      const followerIndexSnap = followerIndexRef ? await tx.get(followerIndexRef) : null;

      const payload: Record<string, unknown> = {
        content: updates.content.slice(0, 2000),
        hashtags: extractHashtags(updates.content),
        mentions: extractMentions(updates.content),
        privacy: updates.privacy,
        updatedAt: serverTimestamp(),
      };
      if (updates.mediaUrls) payload.mediaUrls = updates.mediaUrls.slice(0, 6);
      tx.update(postRef, payload);

      if (followerIndexRef && authorId) {
        if (updates.privacy === 'followers') {
          tx.set(followerIndexRef, {
            postId,
            authorId,
            privacy: 'followers',
            createdAt: serverTimestamp(),
          });
        } else if (followerIndexSnap?.exists()) {
          tx.delete(followerIndexRef);
        }
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePost(postId: string, authorId: string, currentUserId: string): Promise<void> {
  const path = `posts/${postId}`;
  const postRef = doc(db, 'posts', postId);
  try {
    await runTransaction(db, async (tx) => {
      const postSnap = await tx.get(postRef);
      if (!postSnap.exists()) {
        return;
      }
      const resolvedAuthorId = String(postSnap.data().authorId || authorId || '');
      const followerIndexRef = resolvedAuthorId
        ? doc(db, 'users', resolvedAuthorId, 'follower_posts', postId)
        : null;
      const shouldUpdateAuthorCount = Boolean(resolvedAuthorId && resolvedAuthorId === currentUserId);
      const userRef = shouldUpdateAuthorCount ? doc(db, 'users', resolvedAuthorId) : null;

      const [followerIndexSnap, userSnap] = await Promise.all([
        followerIndexRef ? tx.get(followerIndexRef) : Promise.resolve(null),
        userRef ? tx.get(userRef) : Promise.resolve(null),
      ]);

      tx.delete(postRef);
      if (followerIndexRef && followerIndexSnap?.exists()) {
        tx.delete(followerIndexRef);
      }
      if (userRef && userSnap?.exists()) {
        const currentCount = Number(userSnap.data().postsCount ?? 0);
        if (currentCount > 0) {
          tx.update(userRef, {
            postsCount: currentCount - 1,
            lastPostId: postId,
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function checkPostLiked(postId: string, uid: string): Promise<boolean> {
  const path = `posts/${postId}/likes/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'posts', postId, 'likes', uid));
    return snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function togglePostLike(
  post: Post,
  actor: UserPublic,
  currentlyLiked: boolean
): Promise<boolean> {
  const path = `posts/${post.id}/likes/${actor.uid}`;
  const likeRef = doc(db, 'posts', post.id, 'likes', actor.uid);
  const postRef = doc(db, 'posts', post.id);
  try {
    const nowLiked = await runTransaction(db, async (tx) => {
      const [likeSnap, postSnap] = await Promise.all([tx.get(likeRef), tx.get(postRef)]);
      if (!postSnap.exists()) {
        throw new Error('Post no longer exists.');
      }
      const currentLikes = Number(postSnap.data().likesCount ?? post.likesCount ?? 0);

      if (currentlyLiked) {
        if (!likeSnap.exists()) {
          return false;
        }
        tx.delete(likeRef);
        if (currentLikes > 0) {
          tx.update(postRef, {
            likesCount: currentLikes - 1,
            updatedAt: serverTimestamp(),
          });
        }
        return false;
      } else {
        if (likeSnap.exists()) {
          return true;
        }
        tx.set(likeRef, {
          userId: actor.uid,
          createdAt: serverTimestamp(),
        });
        tx.update(postRef, {
          likesCount: currentLikes + 1,
          updatedAt: serverTimestamp(),
        });
        return true;
      }
    });

    if (nowLiked && !currentlyLiked && post.authorId !== actor.uid) {
      await createNotification({
        recipientId: post.authorId,
        actor,
        type: 'like',
        targetId: post.id,
        message: `${actor.displayName} liked your post.`,
      }).catch(() => {});
    }
    return nowLiked;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function recordPostShare(postId: string, actorUid: string): Promise<boolean> {
  if (!actorUid) {
    throw new Error('Sign in to share posts.');
  }
  const path = `posts/${postId}/shares/${actorUid}`;
  const shareRef = doc(db, 'posts', postId, 'shares', actorUid);
  const postRef = doc(db, 'posts', postId);
  try {
    return await runTransaction(db, async (tx) => {
      const [shareSnap, postSnap] = await Promise.all([tx.get(shareRef), tx.get(postRef)]);
      if (!postSnap.exists()) {
        throw new Error('Post no longer exists.');
      }
      if (shareSnap.exists()) {
        return false;
      }
      const currentShares = Number(postSnap.data().sharesCount ?? 0);
      tx.set(shareRef, {
        userId: actorUid,
        createdAt: serverTimestamp(),
      });
      tx.update(postRef, {
        sharesCount: currentShares + 1,
        updatedAt: serverTimestamp(),
      });
      return true;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchPostComments(postId: string): Promise<PostComment[]> {
  const path = `posts/${postId}/comments`;
  try {
    const q = query(
      collection(db, 'posts', postId, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as PostComment)).reverse();
  } catch (err) {
    if (isIndexOrPreconditionError(err)) {
      try {
        const fallbackSnap = await getDocs(
          query(collection(db, 'posts', postId, 'comments'), limit(100))
        );
        return fallbackSnap.docs
          .map((d) => ({ id: d.id, ...d.data() } as PostComment))
          .sort((a, b) => getTimestampMs(a.createdAt) - getTimestampMs(b.createdAt));
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribePostComments(
  postId: string,
  onData: (comments: PostComment[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'posts', postId, 'comments'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  let disposed = false;
  let activeUnsub: () => void = () => {};

  activeUnsub = onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PostComment)).reverse());
    },
    (err) => {
      if (isIndexOrPreconditionError(err) && !disposed) {
        const fallbackQ = query(collection(db, 'posts', postId, 'comments'), limit(100));
        activeUnsub = onSnapshot(
          fallbackQ,
          (snap) => {
            const sorted = snap.docs
              .map((d) => ({ id: d.id, ...d.data() } as PostComment))
              .sort((a, b) => getTimestampMs(a.createdAt) - getTimestampMs(b.createdAt));
            onData(sorted);
          },
          (fallbackErr) => {
            if (onError) onError(fallbackErr);
          }
        );
        return;
      }
      if (onError) onError(err);
    }
  );

  return () => {
    disposed = true;
    activeUnsub();
  };
}

export async function addPostComment(
  post: Post,
  actor: UserPublic,
  content: string
): Promise<string> {
  const trimmed = content.trim().slice(0, 800);
  if (!trimmed) {
    throw new Error('Comment cannot be empty.');
  }
  const commentId = makeId('cmt');
  const path = `posts/${post.id}/comments/${commentId}`;
  const commentRef = doc(db, 'posts', post.id, 'comments', commentId);
  const postRef = doc(db, 'posts', post.id);
  const safeUsername =
    actor.username && actor.username.trim().length >= 3
      ? actor.username.trim().slice(0, 30)
      : `user_${actor.uid.slice(0, 8)}`;
  const safeName =
    actor.displayName && actor.displayName.trim().length >= 1
      ? actor.displayName.trim().slice(0, 60)
      : safeUsername;
  const payload: Record<string, unknown> = {
    authorId: actor.uid,
    authorName: safeName,
    authorUsername: safeUsername,
    content: trimmed,
    createdAt: serverTimestamp(),
  };
  if (actor.photoURL && actor.photoURL.length <= 200000) {
    payload.authorPhoto = actor.photoURL;
  }

  try {
    await runTransaction(db, async (tx) => {
      const postSnap = await tx.get(postRef);
      if (!postSnap.exists()) {
        throw new Error('Post no longer exists.');
      }
      const currentCount = Number(postSnap.data().commentsCount ?? 0);
      tx.set(commentRef, payload);
      tx.update(postRef, {
        commentsCount: currentCount + 1,
        lastCommentId: commentId,
        updatedAt: serverTimestamp(),
      });
    });

    if (post.authorId !== actor.uid) {
      await createNotification({
        recipientId: post.authorId,
        actor,
        type: 'comment',
        targetId: post.id,
        message: `${safeName} commented: "${trimmed.slice(0, 60)}"`,
      }).catch(() => {});
    }
    return commentId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deletePostComment(
  postId: string,
  commentId: string,
  fallbackCurrentCount = 0
): Promise<void> {
  const path = `posts/${postId}/comments/${commentId}`;
  const commentRef = doc(db, 'posts', postId, 'comments', commentId);
  const postRef = doc(db, 'posts', postId);
  try {
    await runTransaction(db, async (tx) => {
      const [commentSnap, postSnap] = await Promise.all([
        tx.get(commentRef),
        tx.get(postRef),
      ]);
      if (!commentSnap.exists()) {
        return;
      }
      tx.delete(commentRef);
      if (postSnap.exists()) {
        const currentCount = Number(postSnap.data().commentsCount ?? fallbackCurrentCount ?? 0);
        if (currentCount > 0) {
          tx.update(postRef, {
            commentsCount: currentCount - 1,
            lastCommentId: commentId,
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Communities
// ---------------------------------------------------------------------------
export function subscribeCommunities(onData: (list: Community[]) => void): () => void {
  const path = 'communities';
  const q = query(
    collection(db, 'communities'),
    where('isPrivate', '==', false),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Community)));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function createCommunity(params: {
  creator: UserPublic;
  name: string;
  description: string;
  category: string;
  isPrivate: boolean;
  coverUrl?: string;
}): Promise<string> {
  const communityId = makeId('comm');
  const path = `communities/${communityId}`;
  try {
    const payload: Record<string, unknown> = {
      name: params.name.trim().slice(0, 60),
      slug: `${makeSlug(params.name)}-${Math.random().toString(36).slice(2, 5)}`,
      description: params.description.trim().slice(0, 500),
      category: params.category.trim().slice(0, 40),
      creatorId: params.creator.uid,
      membersCount: 1,
      isPrivate: params.isPrivate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.coverUrl && params.coverUrl.length <= 250000) payload.coverUrl = params.coverUrl;
    await setDoc(doc(db, 'communities', communityId), payload);

    const memberPayload: Record<string, unknown> = {
      userId: params.creator.uid,
      displayName: params.creator.displayName,
      username: params.creator.username,
      role: 'owner',
      joinedAt: serverTimestamp(),
    };
    if (params.creator.photoURL && params.creator.photoURL.length <= 200000) {
      memberPayload.photoURL = params.creator.photoURL;
    }
    await setDoc(doc(db, 'communities', communityId, 'members', params.creator.uid), memberPayload);
    return communityId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function getCommunityById(communityId: string): Promise<Community | null> {
  try {
    const snap = await getDoc(doc(db, 'communities', communityId));
    return snap.exists() ? ({ id: snap.id, ...snap.data() } as Community) : null;
  } catch (err) {
    console.warn('Community deep link could not be resolved:', err);
    return null;
  }
}

export async function fetchCommunityMembers(communityId: string): Promise<CommunityMember[]> {
  const path = `communities/${communityId}/members`;
  try {
    const snap = await getDocs(collection(db, 'communities', communityId, 'members'));
    return snap.docs.map((d) => d.data() as CommunityMember);
  } catch (err) {
    console.warn('Community members could not be loaded:', err);
    throw new Error('communityLoadFailed');
  }
}

export async function toggleCommunityMembership(
  community: Community,
  user: UserPublic,
  isMember: boolean
): Promise<boolean> {
  const path = `communities/${community.id}/members/${user.uid}`;
  const commRef = doc(db, 'communities', community.id);
  const memberRef = doc(db, 'communities', community.id, 'members', user.uid);
  try {
    return await runTransaction(db, async (tx) => {
      const [commSnap, memberSnap] = await Promise.all([tx.get(commRef), tx.get(memberRef)]);
      if (!commSnap.exists()) {
        throw new Error('Community no longer exists.');
      }
      const currentMembers = Number(commSnap.data().membersCount ?? community.membersCount ?? 0);

      if (isMember) {
        if (!memberSnap.exists()) return false;
        tx.delete(memberRef);
        if (currentMembers > 0) {
          tx.update(commRef, {
            membersCount: currentMembers - 1,
            updatedAt: serverTimestamp(),
          });
        }
        return false;
      } else {
        if (memberSnap.exists()) return true;
        const payload: Record<string, unknown> = {
          userId: user.uid,
          displayName: user.displayName,
          username: user.username,
          role: 'member',
          joinedAt: serverTimestamp(),
        };
        if (user.photoURL && user.photoURL.length <= 200000) {
          payload.photoURL = user.photoURL;
        }
        tx.set(memberRef, payload);
        tx.update(commRef, {
          membersCount: currentMembers + 1,
          updatedAt: serverTimestamp(),
        });
        return true;
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function setCommunityMemberRole(
  communityId: string,
  targetUserId: string,
  role: 'moderator' | 'member'
): Promise<void> {
  const path = `communities/${communityId}/members/${targetUserId}`;
  try {
    await updateDoc(doc(db, 'communities', communityId, 'members', targetUserId), { role });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Direct Messaging
// ---------------------------------------------------------------------------
export function getConversationId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export async function getConversationById(conversationId: string): Promise<Conversation | null> {
  if (!conversationId) return null;
  const path = `conversations/${conversationId}`;
  try {
    const snap = await getDoc(doc(db, 'conversations', conversationId));
    return snap.exists() ? ({ id: snap.id, ...snap.data() } as Conversation) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeConversations(
  uid: string,
  onData: (items: Conversation[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const sortConversations = (docs: Conversation[]) =>
    docs.sort((a, b) => getTimestampMs(b.lastMessageAt) - getTimestampMs(a.lastMessageAt));

  const primaryQ = query(
    collection(db, 'conversations'),
    where('participantIds', 'array-contains', uid),
    orderBy('lastMessageAt', 'desc'),
    limit(30)
  );
  const fallbackQ = query(
    collection(db, 'conversations'),
    where('participantIds', 'array-contains', uid),
    limit(50)
  );

  let activeUnsub: () => void = () => {};
  let disposed = false;

  const subscribeFallback = () => {
    if (disposed) return;
    activeUnsub = onSnapshot(
      fallbackQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Conversation));
        onData(sortConversations(list));
      },
      (err) => {
        if (onError) {
          onError(err);
        } else {
          console.error('subscribeConversations fallback error:', err);
        }
      }
    );
  };

  activeUnsub = onSnapshot(
    primaryQ,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Conversation)));
    },
    (err) => {
      if (isIndexOrPreconditionError(err)) {
        subscribeFallback();
        return;
      }
      if (onError) {
        onError(err);
      } else {
        console.error('subscribeConversations error:', err);
      }
    }
  );

  return () => {
    disposed = true;
    activeUnsub();
  };
}

export function subscribeConversationMessages(
  conversationId: string,
  onData: (msgs: DirectMessage[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const sortMessagesAsc = (list: DirectMessage[]) =>
    list.sort((a, b) => getTimestampMs(a.createdAt) - getTimestampMs(b.createdAt));

  const primaryQ = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(80)
  );
  const fallbackQ = query(
    collection(db, 'conversations', conversationId, 'messages'),
    limit(120)
  );

  let activeUnsub: () => void = () => {};
  let disposed = false;

  const subscribeFallback = () => {
    if (disposed) return;
    activeUnsub = onSnapshot(
      fallbackQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as DirectMessage));
        onData(sortMessagesAsc(list));
      },
      (err) => {
        if (onError) {
          onError(err);
        } else {
          console.error('subscribeConversationMessages fallback error:', err);
        }
      }
    );
  };

  activeUnsub = onSnapshot(
    primaryQ,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as DirectMessage)).reverse();
      onData(list);
    },
    (err) => {
      if (isIndexOrPreconditionError(err)) {
        subscribeFallback();
        return;
      }
      if (onError) {
        onError(err);
      } else {
        console.error('subscribeConversationMessages error:', err);
      }
    }
  );

  return () => {
    disposed = true;
    activeUnsub();
  };
}

function buildParticipantSummaryEntry(user: UserPublic) {
  const displayName = (user.displayName || 'VYBE User').trim().slice(0, 60) || 'VYBE User';
  const username = (user.username || 'vybe_user').trim().slice(0, 30) || 'vybe_user';
  const photoURL =
    typeof user.photoURL === 'string' && user.photoURL.length <= 200000 ? user.photoURL : '';
  return { displayName, username, photoURL };
}

async function assertRecipientAllowsMessages(recipientId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Authentication required.');
  const idToken = await currentUser.getIdToken();
  const response = await fetch('/api/message-policy', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ recipientId }) });
  if (response.status === 403) throw new Error(localStorage.getItem('vybe_lang') === 'ar' ? 'هذا المستخدم لا يقبل الرسائل' : 'This user does not accept messages');
  if (!response.ok) throw new Error('تعذر التحقق من إعدادات استقبال الرسائل. حاول مرة أخرى.');
}

export async function startOrOpenConversation(
  me: UserPublic,
  other: UserPublic
): Promise<string> {
  if (!me?.uid || !other?.uid) {
    throw new Error('User profile information is missing.');
  }
  if (me.uid === other.uid) {
    throw new Error('Cannot start a direct message conversation with yourself.');
  }
  if (await isPairBlocked(me.uid, other.uid)) {
    throw new Error('Messaging is unavailable because one of the accounts has blocked the other.');
  }
  await assertRecipientAllowsMessages(other.uid);
  const convId = getConversationId(me.uid, other.uid);
  const path = `conversations/${convId}`;
  try {
    const ref = doc(db, 'conversations', convId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.id;
    }

    // Also check if an existing conversation exists between these two users under another ID
    try {
      const existingSnap = await getDocs(
        query(
          collection(db, 'conversations'),
          where('participantIds', 'array-contains', me.uid),
          limit(50)
        )
      );
      const existingDoc = existingSnap.docs.find((d) => {
        const ids = d.data()?.participantIds;
        return Array.isArray(ids) && ids.includes(other.uid);
      });
      if (existingDoc) {
        return existingDoc.id;
      }
    } catch {
      // Proceed to creating deterministic 1-to-1 conversation below
    }

    try {
      await setDoc(ref, {
        participantIds: [me.uid, other.uid].sort(),
        participantSummary: {
          [me.uid]: buildParticipantSummaryEntry(me),
          [other.uid]: buildParticipantSummaryEntry(other),
        },
        lastMessage: '',
        lastSenderId: me.uid,
        unreadBy: [],
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
    } catch (createErr) {
      // Handle race condition if the peer created the deterministic conversation simultaneously
      const raceSnap = await getDoc(ref).catch(() => null);
      if (raceSnap?.exists()) {
        return raceSnap.id;
      }
      throw createErr;
    }
    return convId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function sendDirectMessage(params: {
  conversation: Conversation;
  sender: UserPublic;
  text?: string;
  imageUrl?: string;
}): Promise<void> {
  const cleanText = params.text?.trim() ? params.text.trim().slice(0, 2000) : '';
  if (!cleanText && !params.imageUrl) {
    throw new Error('Message cannot be empty.');
  }
  const msgId = makeId('msg');
  const path = `conversations/${params.conversation.id}/messages/${msgId}`;
  const otherUid = params.conversation.participantIds.find((id) => id !== params.sender.uid) || '';
  if (!otherUid || (await isPairBlocked(params.sender.uid, otherUid))) {
    throw new Error('Messaging is unavailable because one of the accounts has blocked the other.');
  }
  await assertRecipientAllowsMessages(otherUid);
  try {
    const msgPayload: Record<string, unknown> = {
      senderId: params.sender.uid,
      read: false,
      createdAt: serverTimestamp(),
    };
    if (cleanText) msgPayload.text = cleanText;
    if (params.imageUrl) msgPayload.imageUrl = params.imageUrl;

    const previewText = cleanText ? cleanText.slice(0, 120) : 'Photo';

    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', params.conversation.id, 'messages', msgId), msgPayload);
    batch.update(doc(db, 'conversations', params.conversation.id), {
      lastMessage: previewText,
      lastSenderId: params.sender.uid,
      lastMessageAt: serverTimestamp(),
      unreadBy: otherUid ? [otherUid] : [],
    });
    await batch.commit();

    if (otherUid) {
      try {
        await createNotification({
          recipientId: otherUid,
          actor: params.sender,
          type: 'message',
          targetId: params.conversation.id,
          message: `${params.sender.displayName}: ${previewText}`.slice(0, 240),
        });
      } catch (notifErr) {
        console.warn('DM notification skipped:', notifErr);
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markConversationRead(
  conversation: Conversation,
  myUid: string,
  messages: DirectMessage[]
): Promise<void> {
  try {
    const ownPrivate = await getDoc(doc(db, 'users', myUid, 'private', 'info')).catch(() => null);
    const showReadReceipts = ownPrivate?.exists() ? ownPrivate.data()?.privacySettings?.showReadReceipts !== false : true;
    if (!showReadReceipts) return;
    if (conversation.unreadBy?.includes(myUid)) {
      await updateDoc(doc(db, 'conversations', conversation.id), {
        unreadBy: conversation.unreadBy.filter((id) => id !== myUid),
      });
    }
    const unreadIncoming = messages.filter((m) => m.senderId !== myUid && !m.read);
    if (unreadIncoming.length > 0) {
      const batch = writeBatch(db);
      unreadIncoming.slice(0, 20).forEach((m) => {
        batch.update(doc(db, 'conversations', conversation.id, 'messages', m.id), {
          read: true,
        });
      });
      await batch.commit();
    }
  } catch (err) {
    console.warn('Mark read skipped:', err);
  }
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
export async function createNotification(params: {
  recipientId: string;
  actor: Pick<UserPublic, 'uid' | 'displayName' | 'photoURL'>;
  type: NotificationType;
  targetId?: string;
  message: string;
}): Promise<void> {
  if (params.recipientId === params.actor.uid) return;
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== params.actor.uid) throw new Error('Authentication required.');
  const idToken = await currentUser.getIdToken();
  const response = await fetch('/api/notify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ recipientId: params.recipientId, type: params.type, targetId: params.targetId }),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(typeof result.error === 'string' ? result.error : 'Notification could not be created.');
  }
}

export function subscribeNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'notifications'),
    where('recipientId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(40)
  );
  const fallbackQ = query(
    collection(db, 'notifications'),
    where('recipientId', '==', uid),
    limit(60)
  );
  let disposed = false;
  let activeUnsub: () => void = () => {};

  activeUnsub = onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() } as NotificationItem)));
    },
    (err) => {
      if (isIndexOrPreconditionError(err) && !disposed) {
        activeUnsub = onSnapshot(
          fallbackQ,
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...d.data() } as NotificationItem))
              .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
              .slice(0, 40);
            onData(list);
          },
          (fallbackErr) => {
            if (onError) onError(fallbackErr);
          }
        );
        return;
      }
      if (onError) onError(err);
    }
  );

  return () => {
    disposed = true;
    activeUnsub();
  };
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(items: NotificationItem[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.slice(0, 40).forEach((n) => {
      batch.update(doc(db, 'notifications', n.id), { read: true });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

// ---------------------------------------------------------------------------
// Marketplace
// ---------------------------------------------------------------------------
export function subscribeMarketplaceProducts(
  onData: (items: MarketplaceProduct[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'marketplace_products'),
    where('status', '==', 'active'),
    orderBy('createdAt', 'desc'),
    limit(40)
  );
  const fallbackQ = query(
    collection(db, 'marketplace_products'),
    where('status', '==', 'active'),
    limit(60)
  );
  let disposed = false;
  let activeUnsub: () => void = () => {};

  activeUnsub = onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() } as MarketplaceProduct)));
    },
    (err) => {
      if (isIndexOrPreconditionError(err) && !disposed) {
        activeUnsub = onSnapshot(
          fallbackQ,
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...d.data() } as MarketplaceProduct))
              .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
              .slice(0, 40);
            onData(list);
          },
          (fallbackErr) => {
            if (onError) onError(fallbackErr);
          }
        );
        return;
      }
      if (onError) onError(err);
    }
  );

  return () => {
    disposed = true;
    activeUnsub();
  };
}

export async function createMarketplaceProduct(params: {
  seller: UserPublic;
  title: string;
  description: string;
  price: number;
  category: string;
  condition: 'new' | 'like_new' | 'used';
  location?: string;
  imageUrls?: string[];
}): Promise<string> {
  const productId = makeId('prod');
  const path = `marketplace_products/${productId}`;
  try {
    const payload: Record<string, unknown> = {
      sellerId: params.seller.uid,
      sellerName: params.seller.displayName,
      sellerUsername: params.seller.username,
      title: params.title.trim().slice(0, 100),
      description: params.description.trim().slice(0, 1500),
      price: Math.max(0, Number(params.price) || 0),
      currency: 'USD',
      category: params.category.trim().slice(0, 40),
      condition: params.condition,
      location: (params.location || params.seller.country || 'Global').slice(0, 80),
      imageUrls: (params.imageUrls || []).slice(0, 5),
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.seller.photoURL && params.seller.photoURL.length <= 200000) {
      payload.sellerPhoto = params.seller.photoURL;
    }
    await setDoc(doc(db, 'marketplace_products', productId), payload);
    return productId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMarketplaceProductStatus(
  productId: string,
  status: 'active' | 'sold' | 'removed'
): Promise<void> {
  const path = `marketplace_products/${productId}`;
  try {
    await updateDoc(doc(db, 'marketplace_products', productId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Reports & Moderation & Ads & Settings
// ---------------------------------------------------------------------------
export async function submitReport(params: {
  reporterId: string;
  targetType: 'post' | 'user' | 'product' | 'community';
  targetId: string;
  reason: string;
  details?: string;
}): Promise<void> {
  const reportId = makeId('rep');
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reporterId: params.reporterId,
      targetType: params.targetType,
      targetId: params.targetId,
      reason: params.reason.slice(0, 80),
      details: (params.details || '').slice(0, 600),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listActiveAds(): Promise<Advertisement[]> {
  const path = 'advertisements';
  try {
    const q = query(
      collection(db, 'advertisements'),
      where('status', '==', 'active'),
      limit(5)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Advertisement));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function recordAdImpression(adId: string): Promise<void> {
  const path = `advertisements/${adId}`;
  try {
    await updateDoc(doc(db, 'advertisements', adId), {
      impressions: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal telemetry failure
  }
}

export async function recordAdClick(adId: string): Promise<void> {
  const path = `advertisements/${adId}`;
  try {
    await updateDoc(doc(db, 'advertisements', adId), {
      clicks: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal telemetry failure
  }
}

// ---------------------------------------------------------------------------
// Smart Notification Filtering
// ---------------------------------------------------------------------------
export function filterNotificationsByPrefs(
  items: NotificationItem[],
  prefs?: NotificationPrefs
): NotificationItem[] {
  if (!prefs) return items;
  return items.filter((item) => {
    switch (item.type) {
      case 'follow':
        return prefs.follows;
      case 'like':
        return prefs.likes;
      case 'comment':
        return prefs.comments;
      case 'mention':
        return prefs.mentions;
      case 'message':
        return prefs.messages;
      case 'community':
        return prefs.community;
      case 'verification':
      case 'appeal':
      case 'system':
        return true;
      default:
        return true;
    }
  });
}

// ---------------------------------------------------------------------------
// Account Verification Requests
// ---------------------------------------------------------------------------
export async function submitVerificationRequest(params: {
  user: UserPublic;
  category: string;
  reason: string;
  portfolioUrl?: string;
}): Promise<string> {
  const reqId = makeId('vreq');
  const path = `verification_requests/${reqId}`;
  try {
    const payload: Record<string, unknown> = {
      userId: params.user.uid,
      displayName: params.user.displayName.slice(0, 60),
      username: params.user.username.slice(0, 30),
      category: params.category.trim().slice(0, 50),
      reason: params.reason.trim().slice(0, 600),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.portfolioUrl?.trim()) {
      payload.portfolioUrl = params.portfolioUrl.trim().slice(0, 300);
    }
    await setDoc(doc(db, 'verification_requests', reqId), payload);
    return reqId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchMyVerificationRequests(uid: string): Promise<VerificationRequest[]> {
  const path = 'verification_requests';
  try {
    const q = query(
      collection(db, 'verification_requests'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as VerificationRequest));
  } catch (err) {
    if (isIndexOrPreconditionError(err)) {
      try {
        const fallbackSnap = await getDocs(
          query(collection(db, 'verification_requests'), where('userId', '==', uid), limit(25))
        );
        return fallbackSnap.docs
          .map((d) => ({ id: d.id, ...d.data() } as VerificationRequest))
          .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
          .slice(0, 10);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// Content & Suspension Appeals
// ---------------------------------------------------------------------------
export async function submitContentAppeal(params: {
  userId: string;
  targetType: ContentAppeal['targetType'];
  targetId: string;
  reason: string;
  details?: string;
}): Promise<string> {
  const appealId = makeId('apl');
  const path = `appeals/${appealId}`;
  try {
    const payload: Record<string, unknown> = {
      userId: params.userId,
      targetType: params.targetType,
      targetId: params.targetId,
      reason: params.reason.trim().slice(0, 120),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.details?.trim()) {
      payload.details = params.details.trim().slice(0, 800);
    }
    await setDoc(doc(db, 'appeals', appealId), payload);
    return appealId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchMyAppeals(uid: string): Promise<ContentAppeal[]> {
  const path = 'appeals';
  try {
    const q = query(
      collection(db, 'appeals'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ContentAppeal));
  } catch (err) {
    if (isIndexOrPreconditionError(err)) {
      try {
        const fallbackSnap = await getDocs(
          query(collection(db, 'appeals'), where('userId', '==', uid), limit(30))
        );
        return fallbackSnap.docs
          .map((d) => ({ id: d.id, ...d.data() } as ContentAppeal))
          .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
          .slice(0, 15);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// Admin Audit Logging & RBAC Operations
// ---------------------------------------------------------------------------
export interface AdminActorContext {
  uid: string;
  displayName: string;
  role: AdminRole;
  photoURL?: string;
}

export async function logAdminAction(params: {
  actor: AdminActorContext;
  action: string;
  targetType: AuditLogEntry['targetType'];
  targetId: string;
  summary: string;
}): Promise<void> {
  const logId = makeId('log');
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      actorId: params.actor.uid,
      actorName: (params.actor.displayName || 'Admin').slice(0, 60),
      actorRole: params.actor.role,
      action: params.action.slice(0, 80),
      targetType: params.targetType,
      targetId: params.targetId.slice(0, 128),
      summary: params.summary.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

export async function adminListAuditLogs(max = 80): Promise<AuditLogEntry[]> {
  const path = 'audit_logs';
  try {
    const snap = await getDocs(
      query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(max))
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditLogEntry));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminListStaffRoles(): Promise<AdminRecord[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => ({ uid: d.id, ...d.data() } as AdminRecord));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function superAdminGrantOrUpdateRole(params: {
  targetUser: UserPublic;
  role: 'admin' | 'moderator';
  permissions: AdminPermission[];
  actor: AdminActorContext;
}): Promise<void> {
  const path = `admins/${params.targetUser.uid}`;
  const ref = doc(db, 'admins', params.targetUser.uid);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        role: params.role,
        permissions: params.permissions,
        grantedBy: params.actor.uid,
        displayName: params.targetUser.displayName.slice(0, 60),
        username: params.targetUser.username.slice(0, 30),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: params.targetUser.uid,
        role: params.role,
        permissions: params.permissions,
        grantedBy: params.actor.uid,
        displayName: params.targetUser.displayName.slice(0, 60),
        username: params.targetUser.username.slice(0, 30),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await logAdminAction({
      actor: params.actor,
      action: existing.exists() ? 'update_staff_role' : 'grant_staff_role',
      targetType: 'role',
      targetId: params.targetUser.uid,
      summary: `Set @${params.targetUser.username} role to ${params.role} (${params.permissions.join(', ')})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function superAdminRevokeRole(
  targetUid: string,
  targetUsername: string,
  actor: AdminActorContext
): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
    await logAdminAction({
      actor,
      action: 'revoke_staff_role',
      targetType: 'role',
      targetId: targetUid,
      summary: `Revoked admin privileges for @${targetUsername}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Admin Operations
export async function adminListAllUsers(): Promise<UserPublic[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs.map((d) => ({ uid: d.id, ...d.data() } as UserPublic));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminUpdateUserModeration(
  uid: string,
  updates: { isSuspended?: boolean; isVerified?: boolean; suspensionReason?: string },
  actor?: AdminActorContext
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.isVerified === 'boolean') payload.isVerified = updates.isVerified;
    if (typeof updates.isSuspended === 'boolean') {
      payload.isSuspended = updates.isSuspended;
      payload.suspensionReason = updates.isSuspended
        ? (updates.suspensionReason || 'Account suspended for violating VYBE community guidelines.').slice(0, 300)
        : '';
    }
    await updateDoc(doc(db, 'users', uid), payload);
    if (actor) {
      const action =
        typeof updates.isSuspended === 'boolean'
          ? updates.isSuspended
            ? 'suspend_user'
            : 'restore_user'
          : updates.isVerified
          ? 'verify_user'
          : 'unverify_user';
      await logAdminAction({
        actor,
        action,
        targetType: 'user',
        targetId: uid,
        summary: `${action.replace('_', ' ')} for user ${uid}${updates.suspensionReason ? `: ${updates.suspensionReason}` : ''}`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminListReports(): Promise<ReportItem[]> {
  const path = 'reports';
  try {
    const snap = await getDocs(
      query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(60))
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ReportItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminResolveReport(
  reportId: string,
  status: 'resolved' | 'dismissed',
  reviewerId: string,
  actor?: AdminActorContext
): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      reviewedBy: reviewerId,
      updatedAt: serverTimestamp(),
    });
    if (actor) {
      await logAdminAction({
        actor,
        action: `report_${status}`,
        targetType: 'report',
        targetId: reportId,
        summary: `Marked report ${reportId} as ${status}`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminListVerificationRequests(): Promise<VerificationRequest[]> {
  const path = 'verification_requests';
  try {
    const snap = await getDocs(
      query(collection(db, 'verification_requests'), orderBy('createdAt', 'desc'), limit(60))
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as VerificationRequest));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminReviewVerificationRequest(params: {
  request: VerificationRequest;
  decision: 'approved' | 'rejected';
  reviewerNote?: string;
  actor: AdminActorContext;
}): Promise<void> {
  const path = `verification_requests/${params.request.id}`;
  try {
    await updateDoc(doc(db, 'verification_requests', params.request.id), {
      status: params.decision,
      reviewerNote: (params.reviewerNote || '').slice(0, 300),
      reviewedBy: params.actor.uid,
      updatedAt: serverTimestamp(),
    });
    if (params.decision === 'approved') {
      await updateDoc(doc(db, 'users', params.request.userId), {
        isVerified: true,
        updatedAt: serverTimestamp(),
      });
    }
    await logAdminAction({
      actor: params.actor,
      action: `verification_${params.decision}`,
      targetType: 'verification',
      targetId: params.request.id,
      summary: `${params.decision} verification request for @${params.request.username}`,
    });
    await createNotification({ recipientId: params.request.userId, actor: params.actor, type: 'verification', targetId: params.request.id, message: '' }).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminListAppeals(): Promise<ContentAppeal[]> {
  const path = 'appeals';
  try {
    const snap = await getDocs(
      query(collection(db, 'appeals'), orderBy('createdAt', 'desc'), limit(60))
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ContentAppeal));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminReviewAppeal(params: {
  appeal: ContentAppeal;
  decision: 'approved' | 'rejected';
  reviewerNote?: string;
  actor: AdminActorContext;
}): Promise<void> {
  const path = `appeals/${params.appeal.id}`;
  try {
    await updateDoc(doc(db, 'appeals', params.appeal.id), {
      status: params.decision,
      reviewerNote: (params.reviewerNote || '').slice(0, 300),
      reviewedBy: params.actor.uid,
      updatedAt: serverTimestamp(),
    });
    if (params.decision === 'approved') {
      if (params.appeal.targetType === 'account_suspension') {
        await updateDoc(doc(db, 'users', params.appeal.userId), {
          isSuspended: false,
          suspensionReason: '',
          updatedAt: serverTimestamp(),
        });
      } else if (params.appeal.targetType === 'product_removal') {
        await updateDoc(doc(db, 'marketplace_products', params.appeal.targetId), {
          status: 'active',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
    await logAdminAction({
      actor: params.actor,
      action: `appeal_${params.decision}`,
      targetType: 'appeal',
      targetId: params.appeal.id,
      summary: `${params.decision} ${params.appeal.targetType} appeal for ${params.appeal.userId}`,
    });
    await createNotification({ recipientId: params.appeal.userId, actor: params.actor, type: 'appeal', targetId: params.appeal.id, message: '' }).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminListAds(): Promise<Advertisement[]> {
  const path = 'advertisements';
  try {
    const snap = await getDocs(query(collection(db, 'advertisements'), limit(30)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Advertisement));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminCreateAd(
  params: {
    sponsorName: string;
    title: string;
    body: string;
    ctaLabel: string;
    targetUrl: string;
    budget: number;
    imageUrl?: string;
  },
  actor?: AdminActorContext
): Promise<void> {
  const adId = makeId('ad');
  const path = `advertisements/${adId}`;
  try {
    const payload: Record<string, unknown> = {
      sponsorName: params.sponsorName.trim().slice(0, 80),
      title: params.title.trim().slice(0, 120),
      body: params.body.trim().slice(0, 500),
      ctaLabel: params.ctaLabel.trim().slice(0, 30),
      targetUrl: params.targetUrl.trim().slice(0, 300),
      budget: Math.max(0, Number(params.budget) || 0),
      impressions: 0,
      clicks: 0,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.imageUrl) payload.imageUrl = params.imageUrl;
    await setDoc(doc(db, 'advertisements', adId), payload);
    if (actor) {
      await logAdminAction({
        actor,
        action: 'create_ad',
        targetType: 'ad',
        targetId: adId,
        summary: `Created ad campaign "${params.title.trim()}" for ${params.sponsorName.trim()}`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function adminToggleAdStatus(
  adId: string,
  status: 'active' | 'paused',
  actor?: AdminActorContext
): Promise<void> {
  const path = `advertisements/${adId}`;
  try {
    await updateDoc(doc(db, 'advertisements', adId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (actor) {
      await logAdminAction({
        actor,
        action: status === 'active' ? 'activate_ad' : 'pause_ad',
        targetType: 'ad',
        targetId: adId,
        summary: `Set ad campaign ${adId} status to ${status}`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getGlobalAppSettings(): Promise<AppSettings | null> {
  const path = 'app_settings/global';
  try {
    const snap = await getDoc(doc(db, 'app_settings', 'global'));
    return snap.exists() ? ({ id: snap.id, ...snap.data() } as AppSettings) : null;
  } catch {
    return null;
  }
}

export async function adminSaveAppSettings(
  settings: Omit<AppSettings, 'id' | 'updatedAt'>,
  adminUid: string,
  actor?: AdminActorContext
): Promise<void> {
  const path = 'app_settings/global';
  try {
    await setDoc(doc(db, 'app_settings', 'global'), {
      ...settings,
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
    if (actor) {
      await logAdminAction({
        actor,
        action: 'update_platform_settings',
        targetType: 'settings',
        targetId: 'global',
        summary: `Updated settings (maintenance=${settings.maintenanceMode}, registrations=${settings.allowRegistrations}, monetization=${settings.monetizationEnabled})`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Idempotent Starter Content Seeding (First-Run Experience)
// ---------------------------------------------------------------------------
export async function seedInitialContentIfEmpty(user: UserPublic): Promise<void> {
  try {
    const existingPosts = await getDocs(
      query(collection(db, 'posts'), where('privacy', '==', 'public'), limit(1))
    );
    if (!existingPosts.empty) return;

    await createPost({
      author: user,
      type: 'image',
      content:
        'Morning light across the studio courtyard. Exploring how quiet concrete and timber spaces shape daily focus. #architecture #design #minimalism',
      mediaUrls: ['/src/assets/images/vybe_post_architecture_1795801853772.jpg'],
      privacy: 'public',
    });

    await createPost({
      author: user,
      type: 'image',
      content:
        'Late afternoon synth session — sketching ambient textures and warm analog basslines for the upcoming creative pack. #music #synth #creators',
      mediaUrls: ['/src/assets/images/vybe_post_music_studio_1795801853575.jpg'],
      privacy: 'public',
    });

    const existingComms = await getDocs(
      query(collection(db, 'communities'), where('isPrivate', '==', false), limit(1))
    );
    if (existingComms.empty) {
      await createCommunity({
        creator: user,
        name: 'Global Creators Collective',
        description: 'A welcoming space for visual designers, filmmakers, musicians, and indie builders sharing works-in-progress.',
        category: 'Design & Art',
        isPrivate: false,
        coverUrl: '/src/assets/images/vybe_hero_community_1795801852626.jpg',
      });
      await createCommunity({
        creator: user,
        name: 'Audio & Synth Lab',
        description: 'Hardware synthesizers, field recording techniques, sound design tips, and weekly stem challenges.',
        category: 'Music',
        isPrivate: false,
        coverUrl: '/src/assets/images/vybe_post_music_studio_1795801853575.jpg',
      });
    }

    const existingProducts = await getDocs(
      query(collection(db, 'marketplace_products'), where('status', '==', 'active'), limit(1))
    );
    if (existingProducts.empty) {
      await createMarketplaceProduct({
        seller: user,
        title: 'Studio Wireless Reference Headphones',
        description: 'Matte charcoal closed-back wireless reference headphones with USB-C lossless audio and 40-hour battery life. Barely used in studio.',
        price: 240,
        category: 'Audio Gear',
        condition: 'like_new',
        location: user.country || 'London',
        imageUrls: ['/src/assets/images/vybe_product_headphones_1795801853618.jpg'],
      });
      await createMarketplaceProduct({
        seller: user,
        title: 'Classic Rangefinder 35mm Film Camera',
        description: 'Mechanical silver and black rangefinder body with crisp 35mm f/2 lens. Clean viewfinder, recently CLA serviced.',
        price: 1450,
        category: 'Photography',
        condition: 'used',
        location: user.country || 'Dubai',
        imageUrls: ['/src/assets/images/vybe_product_camera_1795801854736.jpg'],
      });
    }
  } catch (err) {
    console.warn('Starter seed skipped:', err);
  }
}
