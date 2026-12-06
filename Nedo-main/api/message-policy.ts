import type { VercelRequest, VercelResponse } from '@vercel/node';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
function adminApp() {
  if (getApps().length) return getApps()[0];
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('Firebase Admin configuration is missing.');
  const sa = JSON.parse(raw);
  return initializeApp({ credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key.replace(/\\n/g, '\n') }), projectId: sa.project_id });
}
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow','POST'); return res.status(405).json({ error:'Method not allowed' }); }
  try {
    const token=(req.headers.authorization||'').match(/^Bearer\\s+(.+)$/i)?.[1];
    if(!token) return res.status(401).json({error:'Authentication required'});
    const app=adminApp(), decoded=await getAuth(app).verifyIdToken(token);
    const db=process.env.FIREBASE_DATABASE_ID?getFirestore(app,process.env.FIREBASE_DATABASE_ID):getFirestore(app);
    const recipientId=typeof req.body?.recipientId==='string'?req.body.recipientId:'';
    if(!/^[A-Za-z0-9_-]{1,128}$/.test(recipientId)||recipientId===decoded.uid) return res.status(400).json({error:'Invalid recipient'});
    const [recipient,follow]=await Promise.all([db.collection('users').doc(recipientId).get(),db.collection('follows').doc(decoded.uid+'_'+recipientId).get()]);
    if(!recipient.exists) return res.status(404).json({error:'User not found'});
    const privateSnap=await db.collection('users').doc(recipientId).collection('private').doc('info').get();
    const prefs=privateSnap.data()?.privacySettings||{};
    const mode=prefs.allowMessagesFrom||'everyone';
    if(mode==='none'||mode==='nobody'||(mode==='followers'&&!follow.exists)) return res.status(403).json({error:'This user does not accept messages'});
    return res.status(200).json({allowed:true});
  } catch(error) { console.error('VYBE message policy check failed:',error); return res.status(500).json({error:'Message permission could not be checked'}); }
}
