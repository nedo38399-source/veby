import type { VercelRequest, VercelResponse } from '@vercel/node';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

function adminApp() {
  if (getApps().length) return getApps()[0];
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('Firebase Admin configuration is missing.');
  const sa = JSON.parse(raw);
  return initializeApp({ credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key.replace(/\\n/g, '\n') }), projectId: sa.project_id });
}
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  try {
    const token = (req.headers.authorization || '').match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    const app = adminApp();
    const decoded = await getAuth(app).verifyIdToken(token);
    const db = process.env.FIREBASE_DATABASE_ID ? getFirestore(app, process.env.FIREBASE_DATABASE_ID) : getFirestore(app);
    const recipientId = typeof req.body?.recipientId === 'string' ? req.body.recipientId : '';
    const type = typeof req.body?.type === 'string' ? req.body.type : '';
    const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId : '';
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(recipientId) || recipientId === decoded.uid) return res.status(400).json({ error: 'Invalid recipient' });
    const allowed = ['follow','like','comment','mention','message','community','verification','appeal'];
    if (!allowed.includes(type)) return res.status(400).json({ error: 'Invalid notification type' });
    const [actorSnap, recipientSnap] = await Promise.all([db.collection('users').doc(decoded.uid).get(), db.collection('users').doc(recipientId).get()]);
    if (!actorSnap.exists || !recipientSnap.exists) return res.status(404).json({ error: 'User not found' });
    const actor = actorSnap.data()!;
    const recipient = recipientSnap.data()!;
    const [blockedForward, blockedReverse] = await Promise.all([db.collection('blocks').doc(decoded.uid + '_' + recipientId).get(), db.collection('blocks').doc(recipientId + '_' + decoded.uid).get()]);
    if (blockedForward.exists || blockedReverse.exists) return res.status(403).json({ error: 'Notification is not allowed' });
    if (actor.isSuspended === true) return res.status(403).json({ error: 'Account unavailable' });
    if (type === 'verification' || type === 'appeal') {
      if (decoded.email_verified !== true) return res.status(403).json({ error: 'Verified admin account required' });
      const adminSnap = await db.collection('admins').doc(decoded.uid).get();
      const authority = await db.collection('system').doc('authority').get();
      if (!adminSnap.exists && authority.data()?.superAdminUid !== decoded.uid) return res.status(403).json({ error: 'Not allowed' });
    }
    if (targetId && !/^[A-Za-z0-9_-]{1,260}$/.test(targetId)) return res.status(400).json({ error: 'Invalid target' });
    const recipientPrivate = await db.collection('users').doc(recipientId).collection('private').doc('info').get();
    const arabic = recipientPrivate.data()?.language === 'ar';
    let message = arabic ? 'لديك إشعار جديد على VYBE' : 'You have a new notification on VYBE';
    const actorName = String(actor.displayName || 'VYBE').slice(0,60);
    const messages: Record<string, [string,string]> = {
      follow: ['بدأ بمتابعتك', 'started following you'], like: ['أعجب بمنشورك', 'liked your post'],
      comment: ['علّق على منشورك', 'commented on your post'], mention: ['أشار إليك في منشور', 'mentioned you in a post'],
      message: ['أرسل إليك رسالة', 'sent you a message'], community: ['لديك تحديث جديد في مجتمعك', 'there is a new community update'],
      verification: ['تم تحديث طلب التوثيق الخاص بك', 'your verification request was updated'], appeal: ['تم تحديث طلب الاستئناف الخاص بك', 'your appeal was updated']
    };
    if (messages[type]) message = messages[type][arabic ? 0 : 1];
    if (type === 'follow' && !(await db.collection('follows').doc(decoded.uid + '_' + recipientId).get()).exists) return res.status(403).json({ error: 'Follow relationship not found' });
    if (['like','comment','mention'].includes(type)) {
      if (!targetId) return res.status(400).json({ error: 'Post target required' });
      const post = await db.collection('posts').doc(targetId).get();
      if (!post.exists || (type !== 'mention' && post.data()?.authorId !== recipientId)) return res.status(403).json({ error: 'Notification target is not valid' });
      if (type === 'like' && !(await db.collection('posts').doc(targetId).collection('likes').doc(decoded.uid).get()).exists) return res.status(403).json({ error: 'Like event not found' });
      if (type === 'comment' && (await db.collection('posts').doc(targetId).collection('comments').where('authorId', '==', decoded.uid).limit(1).get()).empty) return res.status(403).json({ error: 'Comment event not found' });
      if (type === 'mention' && (!Array.isArray(post.data()?.mentions) || !post.data()!.mentions.includes(String(recipient.username || '').toLowerCase()))) return res.status(403).json({ error: 'Mention target is not valid' });
    }
    if (type === 'message') {
      const conv = targetId ? await db.collection('conversations').doc(targetId).get() : null;
      const ids = conv?.data()?.participantIds;
      if (!conv?.exists || !Array.isArray(ids) || !ids.includes(decoded.uid) || !ids.includes(recipientId) || conv.data()?.lastSenderId !== decoded.uid) return res.status(403).json({ error: 'Conversation target is not valid' });
    }
    if (type === 'community') {
      const community = targetId ? await db.collection('communities').doc(targetId).get() : null;
      if (!community?.exists || (community.data()?.creatorId !== recipientId && !(await db.collection('communities').doc(targetId).collection('members').doc(recipientId).get()).exists) || (community.data()?.creatorId !== decoded.uid && !(await db.collection('communities').doc(targetId).collection('members').doc(decoded.uid).get()).exists)) return res.status(403).json({ error: 'Community target is not valid' });
    }
    if (type === 'verification') {
      const request = targetId ? await db.collection('verification_requests').doc(targetId).get() : null;
      if (!request?.exists || request.data()?.userId !== recipientId) return res.status(403).json({ error: 'Verification target is not valid' });
    }
    if (type === 'appeal') {
      const appeal = targetId ? await db.collection('appeals').doc(targetId).get() : null;
      if (!appeal?.exists || appeal.data()?.userId !== recipientId) return res.status(403).json({ error: 'Appeal target is not valid' });
    }
    const ref = db.collection('notifications').doc();
    const data: Record<string, unknown> = { recipientId, actorId: decoded.uid, actorName, type, message, read: false, createdAt: FieldValue.serverTimestamp() };
    if (actor.photoURL) data.actorPhoto = String(actor.photoURL).slice(0,200000);
    if (targetId) data.targetId = targetId;
    await ref.set(data);
    try {
      const tokenSnap = await db.collection('pushTokens').doc(recipientId + '_web').get();
      const pushToken = tokenSnap.data()?.token;
      if (typeof pushToken === 'string' && pushToken.length >= 20) {
        const base = (process.env.VYBE_PUBLIC_APP_URL || 'https://vybe-social-gamma.vercel.app').replace(/\/$/, '');
        await getMessaging(app).send({ token: pushToken, notification: { title: actorName, body: message }, data: { notificationId: ref.id, url: base + '/?notificationId=' + encodeURIComponent(ref.id) }, webpush: { notification: { icon: base + '/pwa-192x192.png', badge: base + '/pwa-192x192.png' } } });
      }
    } catch (pushError) { console.warn('VYBE push send failed:', pushError); }
    return res.status(201).json({ ok: true, notificationId: ref.id });
  } catch (error) {
    console.error('VYBE notification failed:', error);
    return res.status(500).json({ error: 'Notification could not be created' });
  }
}
