import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  runTransaction,
} from 'firebase/firestore';
import {
  appleProvider,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  ALL_ADMIN_PERMISSIONS,
  type AdminPermission,
  type AdminRecord,
  type AdminRole,
  type SystemAuthority,
  type UserPrivate,
  type UserPublic,
} from '../types/vybe';
import { seedInitialContentIfEmpty } from '../services/vybeData';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserPublic | null;
  privateData: UserPrivate | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  adminRole: AdminRole | null;
  adminPermissions: AdminPermission[];
  hasPermission: (perm: AdminPermission) => boolean;
  systemAuthority: SystemAuthority | null;
  authorityLoaded: boolean;
  needsSuperAdminProfileSync: boolean;
  syncSuperAdminProfile: () => Promise<void>;
  isAuthReady: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithGoogle: () => Promise<void>;
  loginWithApple: () => Promise<void>;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  registerWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    username: string;
    country: string;
  }) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  syncAuthDisplayName: (displayName: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function formatUsername(raw: string, uid: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 22);
  if (clean.length >= 3) return clean;
  return `vybe_${uid.slice(0, 6).toLowerCase()}`;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserPublic | null>(null);
  const [privateData, setPrivateData] = useState<UserPrivate | null>(null);
  const [systemAuthority, setSystemAuthority] = useState<SystemAuthority | null>(null);
  const [authorityLoaded, setAuthorityLoaded] = useState(false);
  const [adminRecord, setAdminRecord] = useState<AdminRecord | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const pendingSignupExtraRef = useRef<
    Record<string, { displayName?: string; username?: string; country?: string }>
  >({});
  const inFlightBootstrapRef = useRef<Map<string, Promise<UserPublic>>>(new Map());

  useEffect(() => {
    testFirestoreConnection();
  }, []);

  const ensureUserDocuments = async (
    user: User,
    extra?: { displayName?: string; username?: string; country?: string }
  ): Promise<UserPublic> => {
    const existingBootstrap = inFlightBootstrapRef.current.get(user.uid);
    if (existingBootstrap) {
      return existingBootstrap;
    }

    const emailKey = (user.email || '').trim().toLowerCase();
    const resolvedExtra = extra || (emailKey ? pendingSignupExtraRef.current[emailKey] : undefined);

    const run = (async (): Promise<UserPublic> => {
      const publicRef = doc(db, 'users', user.uid);
      const privateRef = doc(db, 'users', user.uid, 'private', 'info');

      let publicSnap;
      try {
        publicSnap = await getDoc(publicRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
      }

      let publicData: UserPublic;
      if (!publicSnap.exists()) {
        const cleanExtraName = resolvedExtra?.displayName?.trim();
        const cleanAuthName = user.displayName?.trim();
        const displayName = (
          cleanExtraName ||
          cleanAuthName ||
          user.email?.split('@')[0] ||
          'VYBE Creator'
        ).slice(0, 60);
        const username = formatUsername(
          resolvedExtra?.username?.trim() || user.email?.split('@')[0] || displayName,
          user.uid
        );
        const newPublic: Record<string, unknown> = {
          uid: user.uid,
          username,
          displayName,
          bio: 'Creating and connecting on VYBE.',
          country: (resolvedExtra?.country?.trim() || 'Global').slice(0, 64),
          interests: ['design', 'music', 'photography'],
          followersCount: 0,
          followingCount: 0,
          postsCount: 0,
          isVerified: false,
          isSuspended: false,
          isPrivateAccount: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (user.photoURL && user.photoURL.length <= 200000) {
          newPublic.photoURL = user.photoURL;
        }
        try {
          const usernameRef = doc(db, 'usernames', username.toLowerCase());
          await runTransaction(db, async (tx) => {
            const [existingProfile, reservation] = await Promise.all([tx.get(publicRef), tx.get(usernameRef)]);
            if (existingProfile.exists()) return;
            if (reservation.exists() && reservation.data().uid !== user.uid) throw new Error('usernameTaken');
            tx.set(usernameRef, { uid: user.uid, createdAt: serverTimestamp() });
            tx.set(publicRef, newPublic);
          });
        } catch (err) {
          if (err instanceof Error && err.message === 'usernameTaken') throw err;
          handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
        }
        const created = await getDoc(publicRef);
        publicData = { uid: user.uid, ...created.data() } as UserPublic;
      } else {
        const existingData = publicSnap.data();
        if (
          existingData &&
          existingData.photoURL === undefined &&
          user.photoURL &&
          user.photoURL.length <= 200000
        ) {
          await setDoc(
            publicRef,
            {
              photoURL: user.photoURL,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {});
          const refreshed = await getDoc(publicRef).catch(() => null);
          publicData = refreshed?.exists()
            ? ({ uid: user.uid, ...refreshed.data() } as UserPublic)
            : ({ uid: user.uid, ...existingData, photoURL: user.photoURL } as UserPublic);
        } else {
          publicData = { uid: user.uid, ...existingData } as UserPublic;
        }
      }

      const normalizedHandle = String(publicData.username || '').toLowerCase();
      if (normalizedHandle.length >= 3) {
        try {
          const reservationRef = doc(db, 'usernames', normalizedHandle);
          await runTransaction(db, async (tx) => {
            const reservation = await tx.get(reservationRef);
            if (!reservation.exists()) tx.set(reservationRef, { uid: user.uid, createdAt: serverTimestamp() });
            else if (reservation.data().uid !== user.uid) console.warn('Existing VYBE handle is already reserved by another account.');
          });
        } catch (reservationError) { console.warn('Could not backfill username reservation:', reservationError); }
      }

      let privateSnap;
      try {
        privateSnap = await getDoc(privateRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}/private/info`);
      }

      if (!privateSnap.exists()) {
        const newPrivate: Record<string, unknown> = {
          uid: user.uid,
          email: user.email || '',
          blockedUserIds: [],
          savedPostIds: [],
          language: localStorage.getItem('vybe_lang') === 'ar' ? 'ar' : 'en',
          theme: (localStorage.getItem('vybe_theme') as 'light' | 'dark' | 'system') || 'system',
          notificationPrefs: {
            follows: true,
            likes: true,
            comments: true,
            mentions: true,
            messages: true,
            community: true,
          },
          privacySettings: {
            privateAccount: false,
            allowMessagesFrom: 'everyone',
            showActivityStatus: true,
            showReadReceipts: true,
            personalizedRecommendations: true,
            safeContentFilter: true,
          },
          subscriptionTier: 'free',
          updatedAt: serverTimestamp(),
        };
        try {
          await setDoc(privateRef, newPrivate);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/private/info`);
        }
      }

      if (emailKey) {
        delete pendingSignupExtraRef.current[emailKey];
      }

      await seedInitialContentIfEmpty(publicData);
      return publicData;
    })();

    inFlightBootstrapRef.current.set(user.uid, run);
    try {
      return await run;
    } finally {
      inFlightBootstrapRef.current.delete(user.uid);
    }
  };

  useEffect(() => {
    let unsubPublic: (() => void) | null = null;
    let unsubPrivate: (() => void) | null = null;
    let unsubAuthority: (() => void) | null = null;
    let unsubAdmin: (() => void) | null = null;

    const cleanupSubs = () => {
      if (unsubPublic) {
        unsubPublic();
        unsubPublic = null;
      }
      if (unsubPrivate) {
        unsubPrivate();
        unsubPrivate = null;
      }
      if (unsubAuthority) {
        unsubAuthority();
        unsubAuthority = null;
      }
      if (unsubAdmin) {
        unsubAdmin();
        unsubAdmin = null;
      }
    };

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      cleanupSubs();
      setFirebaseUser(user);
      setAuthError(null);
      setProfile(null);
      setPrivateData(null);
      if (!user) {
        setProfile(null);
        setPrivateData(null);
        setSystemAuthority(null);
        setAuthorityLoaded(false);
        setAdminRecord(null);
        setIsAuthReady(true);
        return;
      }

      try {
        const emailKey = (user.email || '').trim().toLowerCase();
        const pendingExtra = emailKey ? pendingSignupExtraRef.current[emailKey] : undefined;
        await ensureUserDocuments(user, pendingExtra);

        unsubAuthority = onSnapshot(
          doc(db, 'system', 'authority'),
          (snap) => {
            setSystemAuthority(snap.exists() ? (snap.data() as SystemAuthority) : null);
            setAuthorityLoaded(true);
          },
          () => {
            setSystemAuthority(null);
            setAuthorityLoaded(true);
          }
        );

        unsubAdmin = onSnapshot(
          doc(db, 'admins', user.uid),
          (snap) => {
            setAdminRecord(snap.exists() ? ({ uid: snap.id, ...snap.data() } as AdminRecord) : null);
          },
          () => {
            setAdminRecord(null);
          }
        );

        unsubPublic = onSnapshot(
          doc(db, 'users', user.uid),
          (snap) => {
            if (snap.exists()) {
              setProfile({ uid: snap.id, ...snap.data() } as UserPublic);
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`)
        );

        unsubPrivate = onSnapshot(
          doc(db, 'users', user.uid, 'private', 'info'),
          (snap) => {
            if (snap.exists()) {
              setPrivateData(snap.data() as UserPrivate);
            }
          },
          (err) =>
            handleFirestoreError(err, OperationType.GET, `users/${user.uid}/private/info`)
        );
      } catch (err) {
        // Keep the Firebase session intact, but expose the bootstrap failure so
        // the UI does not silently fall back to the signed-out experience.
        const message = mapAuthError(err);
        setAuthError(message);
        console.error('Auth bootstrap error:', err);
      } finally {
        setIsAuthReady(true);
      }
    });

    return () => {
      unsubAuth();
      cleanupSubs();
    };
  }, []);

  const isSuperAdmin = useMemo(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return false;
    return (
      systemAuthority?.superAdminUid === firebaseUser.uid ||
      adminRecord?.role === 'super_admin'
    );
  }, [firebaseUser, systemAuthority, adminRecord]);

  const adminRole: AdminRole | null = useMemo(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return null;
    if (isSuperAdmin) return 'super_admin';
    return adminRecord?.role || null;
  }, [firebaseUser, isSuperAdmin, adminRecord]);

  const adminPermissions: AdminPermission[] = useMemo(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return [];
    if (isSuperAdmin) return ALL_ADMIN_PERMISSIONS;
    return adminRecord?.permissions || [];
  }, [firebaseUser, isSuperAdmin, adminRecord]);

  const isAdmin = isSuperAdmin || adminRole !== null;

  const hasPermission = useCallback(
    (perm: AdminPermission) => {
      if (!firebaseUser || !firebaseUser.emailVerified) return false;
      if (isSuperAdmin) return true;
      return adminPermissions.includes(perm);
    },
    [firebaseUser, isSuperAdmin, adminPermissions]
  );

  const needsSuperAdminProfileSync = useMemo(() => {
    if (!firebaseUser || !authorityLoaded || !systemAuthority) return false;
    if (!firebaseUser.emailVerified) return false;
    return systemAuthority.superAdminUid === firebaseUser.uid && adminRecord === null;
  }, [firebaseUser, authorityLoaded, systemAuthority, adminRecord]);

  const syncSuperAdminProfile = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('Authentication required.');
    await user.reload();
    if (!user.emailVerified) {
      throw new Error('Verified email is required for Super Admin operations.');
    }
    if (!systemAuthority || systemAuthority.superAdminUid !== user.uid) {
      throw new Error('Super Admin authority is not bound to this account in /system/authority.');
    }

    const adminRef = doc(db, 'admins', user.uid);
    try {
      await setDoc(adminRef, {
        uid: user.uid,
        role: 'super_admin',
        permissions: ALL_ADMIN_PERMISSIONS,
        grantedBy: user.uid,
        displayName: (profile?.displayName || user.displayName || 'Super Admin').slice(0, 60),
        username: (profile?.username || 'super_admin').slice(0, 30),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'audit_logs', `log_${Date.now()}_sync`), {
        actorId: user.uid,
        actorName: (profile?.displayName || user.displayName || 'Super Admin').slice(0, 60),
        actorRole: 'super_admin',
        action: 'sync_super_admin_record',
        targetType: 'role',
        targetId: user.uid,
        summary: 'Synced Super Admin directory record from locked /system/authority',
        createdAt: serverTimestamp(),
      }).catch(() => {});
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `admins/${user.uid}`);
    }
  }, [profile, systemAuthority]);

  const mapAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/operation-not-allowed')) {
      return 'This sign-in method is not enabled yet in Firebase Console -> Authentication -> Sign-in method.';
    }
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      return 'Invalid email or password.';
    }
    if (msg.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists.';
    }
    if (msg.includes('auth/weak-password')) {
      return 'Password should be at least 6 characters.';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return 'Sign-in window was closed before completion.';
    }
    return msg;
  };

  const loginWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const m = mapAuthError(err);
      setAuthError(m);
      throw new Error(m);
    }
  };

  const loginWithApple = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, appleProvider);
    } catch (err) {
      const m = mapAuthError(err);
      setAuthError(m);
      throw new Error(m);
    }
  };

  const loginWithEmail = async (email: string, pass: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), pass);
    } catch (err) {
      const m = mapAuthError(err);
      setAuthError(m);
      throw new Error(m);
    }
  };

  const registerWithEmail = async (params: {
    email: string;
    password: string;
    displayName: string;
    username: string;
    country: string;
  }) => {
    setAuthError(null);
    const trimmedEmail = params.email.trim();
    const emailKey = trimmedEmail.toLowerCase();
    const signupExtra = {
      displayName: params.displayName.trim(),
      username: params.username.trim(),
      country: params.country.trim(),
    };
    const requestedHandle = signupExtra.username.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 30);
    try {
      if (requestedHandle.length < 3) throw new Error('Username must be at least 3 characters.');
      const handleReservation = await getDoc(doc(db, 'usernames', requestedHandle));
      if (handleReservation.exists()) throw new Error('usernameTaken');
      pendingSignupExtraRef.current[emailKey] = signupExtra;
      const cred = await createUserWithEmailAndPassword(
        auth,
        trimmedEmail,
        params.password
      );
      if (signupExtra.displayName) {
        await updateProfile(cred.user, { displayName: signupExtra.displayName }).catch(() => {});
      }
      await ensureUserDocuments(cred.user, signupExtra);
      await sendEmailVerification(cred.user);
    } catch (err) {
      delete pendingSignupExtraRef.current[emailKey];
      const m = mapAuthError(err);
      setAuthError(m);
      throw new Error(m);
    }
  };

  const sendPasswordReset = async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const m = mapAuthError(err);
      setAuthError(m);
      throw new Error(m);
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const refreshVerification = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    setFirebaseUser({ ...auth.currentUser });
    return auth.currentUser.emailVerified;
  };

  const logout = async () => {
    await signOut(auth);
  };

  const deleteAccount = async () => {
    if (!auth.currentUser) return;
    const uid = auth.currentUser.uid;
    try {
      await deleteDoc(doc(db, 'users', uid, 'private', 'info')).catch(() => {});
      await deleteDoc(doc(db, 'users', uid)).catch(() => {});
      await deleteUser(auth.currentUser);
    } catch (err) {
      const m = mapAuthError(err);
      setAuthError(m);
      throw new Error(m);
    }
  };

  const syncAuthDisplayName = useCallback(async (displayName: string) => {
    if (!auth.currentUser) return;
    const clean = displayName.trim().slice(0, 60);
    if (!clean) return;
    await updateProfile(auth.currentUser, { displayName: clean }).catch(() => {});
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        privateData,
        isAdmin,
        isSuperAdmin,
        adminRole,
        adminPermissions,
        hasPermission,
        systemAuthority,
        authorityLoaded,
        needsSuperAdminProfileSync,
        syncSuperAdminProfile,
        isAuthReady,
        authError,
        clearAuthError: () => setAuthError(null),
        loginWithGoogle,
        loginWithApple,
        loginWithEmail,
        registerWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshVerification,
        logout,
        deleteAccount,
        syncAuthDisplayName,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
