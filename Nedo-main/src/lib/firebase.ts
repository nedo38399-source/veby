import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const appleProvider = new OAuthProvider('apple.com');

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function toUserMessage(error: unknown): string {
  const code = String((error as { code?: string })?.code || '');
  const arabic = typeof localStorage !== 'undefined' && localStorage.getItem('vybe_lang') === 'ar';
  const messages: Record<string, [string, string]> = {
    'permission-denied': ['You do not have permission to do that.', 'ليس لديك إذن لتنفيذ هذا الإجراء.'],
    'failed-precondition': ['This action is temporarily unavailable. Please try again.', 'هذا الإجراء غير متاح مؤقتًا. حاول مرة أخرى.'],
    unavailable: ['The service is temporarily unavailable. Check your connection.', 'الخدمة غير متاحة مؤقتًا. تحقق من اتصالك.'],
    'not-found': ['The requested item could not be found.', 'لم يتم العثور على العنصر المطلوب.'],
    unauthenticated: ['Please sign in and try again.', 'سجّل الدخول ثم حاول مرة أخرى.'],
  };
  return messages[code]?.[arabic ? 1 : 0] || (arabic ? 'حدث خطأ. حاول مرة أخرى.' : 'Something went wrong. Please try again.');
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(toUserMessage(error));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'app_settings', 'global'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore appears offline. Verify firebase-applet-config.json.');
      return false;
    }
    return true;
  }
}
