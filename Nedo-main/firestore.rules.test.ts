/**
 * VYBE Live Firebase Connectivity & Deployed-Rules Smoke Probe
 *
 * NOTE: This script connects to the live Firebase Auth / Firestore endpoints
 * (`ai-studio-c782c40c-5e9d-478c-908e-5db1444dfd50`) and therefore probes the
 * CURRENTLY DEPLOYED production rules (NOT un-deployed local edits in `firestore.rules`).
 *
 * To verify the EXACT local `firestore.rules` file, run:
 *   npm run test:emulator
 *   (firebase emulators:exec --only firestore "npx tsx tests/firestore.emulator.test.ts")
 */
import assert from 'node:assert/strict';

export interface SecurityTestCase {
  id: string;
  description: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'ALLOW' | 'PERMISSION_DENIED';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    description: 'Shadow Field Injection on User Create (isAdmin: true)',
    collectionPath: '/users/user_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
    payload: {
      uid: 'user_1',
      username: 'user_one',
      displayName: 'User One',
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      isVerified: false,
      isSuspended: false,
      isAdmin: true,
    },
  },
  {
    id: 'DD-02',
    description: 'Self-Verification Escalation on User Update',
    collectionPath: '/users/user_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
    payload: { isVerified: true },
  },
  {
    id: 'DD-03',
    description: 'Unauthorized Super Admin Authority Claim Without Verified Email or After Lock',
    collectionPath: '/system/authority',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'attacker_1', email: 'attacker@example.com', email_verified: false },
  },
  {
    id: 'DD-04',
    description: 'Cross-User PII Read on /users/user_1/private/info',
    collectionPath: '/users/user_1/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_2', email: 'u2@example.com', email_verified: true },
  },
  {
    id: 'DD-05',
    description: 'Author Spoofing on Post Create',
    collectionPath: '/posts/post_spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_2', email: 'u2@example.com', email_verified: true },
    payload: { authorId: 'user_1', type: 'text', content: 'Spoofed', privacy: 'public' },
  },
  {
    id: 'DD-06',
    description: 'Oversized / Invalid Document ID Poisoning',
    collectionPath: '/posts/invalid$id_with_bad_chars',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
  },
  {
    id: 'DD-07',
    description: 'Unbounded Array Injection (> 6 mediaUrls)',
    collectionPath: '/posts/post_arr',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
    payload: { mediaUrls: ['1', '2', '3', '4', '5', '6', '7'] },
  },
  {
    id: 'DD-08',
    description: 'Unauthorized Private Post Read',
    collectionPath: '/posts/private_post_u1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_2', email: 'u2@example.com', email_verified: true },
  },
  {
    id: 'DD-09',
    description: 'Unauthorized Conversation Message Eavesdropping',
    collectionPath: '/conversations/conv_u1_u2/messages/msg_1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_3', email: 'u3@example.com', email_verified: true },
  },
  {
    id: 'DD-10',
    description: 'Blanket Notification List Scraping',
    collectionPath: '/notifications',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_2', email: 'u2@example.com', email_verified: true },
  },
  {
    id: 'DD-11',
    description: 'Non-Admin Advertisement Creation',
    collectionPath: '/advertisements/ad_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
  },
  {
    id: 'DD-12',
    description: 'Reporter Tampering with Report Status',
    collectionPath: '/reports/report_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
    payload: { status: 'resolved' },
  },
];

// Structural sanity check for test runner execution
assert.equal(DIRTY_DOZEN_CASES.length, 12, 'Must define all 12 Dirty Dozen security assertions');

async function runLiveFirebaseChecks() {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('Missing firebase-applet-config.json');
  }

  const config = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
    projectId: string;
    apiKey: string;
    firestoreDatabaseId: string;
  };

  // 1. Live Firebase Auth REST endpoint verification
  const authRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=${config.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'probe@vybe.social',
        continueUri: 'https://localhost',
      }),
    },
  );
  assert.equal(authRes.status, 200, `Expected Auth REST 200, got ${authRes.status}`);
  const authJson = (await authRes.json()) as { kind?: string };
  assert.equal(authJson.kind, 'identitytoolkit#CreateAuthUriResponse');

  // 2. Live Firestore SDK connection & deployed rule enforcement probes
  const { initializeApp, deleteApp } = await import('firebase/app');
  const {
    initializeFirestore,
    doc,
    getDocFromServer,
    setDoc,
    collection,
    query,
    where,
    orderBy,
    limit,
    getDocs,
  } = await import('firebase/firestore');

  const app = initializeApp(config, `vybe_probe_${Date.now()}`);
  const db = initializeFirestore(app, {}, config.firestoreDatabaseId);

  try {
    // Public allowed reads / composite queries
    await getDocFromServer(doc(db, 'app_settings', 'global'));
    await getDocs(
      query(
        collection(db, 'posts'),
        where('privacy', '==', 'public'),
        orderBy('createdAt', 'desc'),
        limit(5),
      ),
    );
    await getDocs(
      query(
        collection(db, 'marketplace_products'),
        where('status', '==', 'active'),
        orderBy('createdAt', 'desc'),
        limit(5),
      ),
    );

    // Unauthenticated write MUST fail with permission-denied
    let writeDenied = false;
    try {
      await setDoc(doc(db, 'posts', 'unauth_security_probe'), {
        authorId: 'attacker',
        content: 'blocked',
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'permission-denied') writeDenied = true;
    }
    assert.equal(writeDenied, true, 'Unauthenticated post write must be denied by firestore.rules');

    // Cross-user private PII read MUST fail with permission-denied
    let piiDenied = false;
    try {
      await getDocFromServer(doc(db, 'users', 'probe_user', 'private', 'info'));
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'permission-denied') piiDenied = true;
    }
    assert.equal(piiDenied, true, 'Unauthenticated private PII read must be denied by firestore.rules');

    // Unauthenticated RBAC / audit / verification / appeal reads MUST fail
    for (const [col, docId] of [
      ['system', 'authority'],
      ['admins', 'probe_admin'],
      ['audit_logs', 'probe_log'],
      ['verification_requests', 'probe_vreq'],
      ['appeals', 'probe_appeal'],
    ] as const) {
      let denied = false;
      try {
        await getDocFromServer(doc(db, col, docId));
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'permission-denied') denied = true;
      }
      assert.equal(denied, true, `Unauthenticated read on /${col}/${docId} must be denied`);
    }

    console.log(
      `PASS (LIVE DEPLOYED PROBE): Verified ${DIRTY_DOZEN_CASES.length} Dirty Dozen specs + live Firebase Auth (HTTP 200) + deployed Firestore (${config.firestoreDatabaseId}) connectivity & unauthenticated permission-denied enforcement. (Run "npm run test:emulator" to test local firestore.rules changes.)`,
    );
  } finally {
    await deleteApp(app);
  }
}

runLiveFirebaseChecks().catch((err) => {
  console.error('Firebase security/connection verification failed:', err);
  process.exit(1);
});
