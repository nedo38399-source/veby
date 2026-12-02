import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { app, db } from '../lib/firebase';

export type WebPushSetupResult =
  | { ok: true }
  | { ok: false; reason: 'unsupported' | 'missing-vapid' | 'permission' | 'token-unavailable' | 'error' };

async function waitForActiveWorker(registration: ServiceWorkerRegistration): Promise<void> {
  if (registration.active) return;
  const worker = registration.installing || registration.waiting;
  if (!worker) throw new Error('Firebase messaging service worker did not start.');
  await new Promise<void>((resolve, reject) => {
    const checkState = () => {
      if (worker.state === 'activated') {
        worker.removeEventListener('statechange', checkState);
        resolve();
      } else if (worker.state === 'redundant') {
        worker.removeEventListener('statechange', checkState);
        reject(new Error('Firebase messaging service worker became redundant.'));
      }
    };
    worker.addEventListener('statechange', checkState);
    checkState();
  });
}

/** Register this browser for background web push. Must be called after a user gesture. */
export async function enableWebPushForUser(uid: string): Promise<WebPushSetupResult> {
  try {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !(await isSupported())) {
      return { ok: false, reason: 'unsupported' };
    }

    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY?.trim();
    if (!vapidKey) return { ok: false, reason: 'missing-vapid' };
    if (Notification.permission !== 'granted') return { ok: false, reason: 'permission' };

    const registration = await navigator.serviceWorker.register('/fcm/firebase-messaging-sw.js', { scope: '/fcm/' });
    await waitForActiveWorker(registration);
    const messaging = getMessaging(app);
    const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
    if (!token) return { ok: false, reason: 'token-unavailable' };

    // One browser token per account for now. A later multi-device version can use one document per token.
    await setDoc(doc(db, 'pushTokens', `${uid}_web`), {
      uid,
      token,
      platform: 'web',
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (error) {
    console.error('VYBE web push setup failed:', error);
    return { ok: false, reason: 'error' };
  }
}
