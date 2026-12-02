import type { VercelRequest, VercelResponse } from '@vercel/node';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

function getAdminApp() {
  const existing = getApps()[0];
  if (existing) return existing;

  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!rawServiceAccount) throw new Error('Missing Firebase Admin service account configuration.');
  const serviceAccount = JSON.parse(rawServiceAccount) as {
    project_id: string;
    client_email: string;
    private_key: string;
  };
  if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error('Firebase Admin service account JSON is incomplete.');
  }
  return initializeApp({
    credential: cert({
      projectId: serviceAccount.project_id,
      clientEmail: serviceAccount.client_email,
      privateKey: serviceAccount.private_key.replace(/\\n/g, '\n'),
    }),
    projectId: serviceAccount.project_id,
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    const authorization = req.headers.authorization || '';
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) return res.status(401).json({ error: 'Authentication required.' });

    const app = getAdminApp();
    const decoded = await getAuth(app).verifyIdToken(match[1]);
    const notificationId = typeof req.body?.notificationId === 'string' ? req.body.notificationId : '';
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(notificationId)) {
      return res.status(400).json({ error: 'Invalid notification reference.' });
    }

    const databaseId = process.env.FIREBASE_DATABASE_ID;
    const db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
    const notificationRef = db.collection('notifications').doc(notificationId);

    // Claim the notification once so retries or repeated requests cannot spam a recipient.
    const notification = await db.runTransaction(async (tx) => {
      const snap = await tx.get(notificationRef);
      if (!snap.exists) throw new Error('Notification not found.');
      const data = snap.data()!;
      if (data.actorId !== decoded.uid) throw new Error('Notification actor mismatch.');
      if (data.recipientId === decoded.uid || typeof data.recipientId !== 'string') {
        throw new Error('Invalid notification recipient.');
      }
      if (data.pushAttemptedAt) return null;
      tx.update(notificationRef, { pushAttemptedAt: FieldValue.serverTimestamp() });
      return data;
    });

    if (!notification) return res.status(200).json({ ok: true, skipped: true });

    const tokenRef = db.collection('pushTokens').doc(`${notification.recipientId}_web`);
    const tokenSnap = await tokenRef.get();
    const token = tokenSnap.data()?.token;
    if (typeof token !== 'string' || token.length < 20) {
      return res.status(200).json({ ok: true, skipped: true, reason: 'no_registered_browser' });
    }

    const baseUrl = (process.env.VYBE_PUBLIC_APP_URL || 'https://vybe-social-gamma.vercel.app').replace(/\/$/, '');
    await getMessaging(app).send({
      token,
      notification: {
        title: typeof notification.actorName === 'string' ? notification.actorName : 'VYBE',
        body: typeof notification.message === 'string' ? notification.message.slice(0, 180) : 'You have a new update on VYBE.',
      },
      data: {
        notificationId,
        url: `${baseUrl}/?notificationId=${encodeURIComponent(notificationId)}`,
      },
      webpush: {
        notification: { icon: `${baseUrl}/pwa-192x192.png`, badge: `${baseUrl}/pwa-192x192.png` },
      },
    });

    return res.status(200).json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown push delivery error.';
    console.error('VYBE push delivery failed:', message);
    return res.status(500).json({ error: 'Push delivery could not be completed.' });
  }
}
