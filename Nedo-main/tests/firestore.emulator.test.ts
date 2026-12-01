/**
 * VYBE Local Firestore Emulator Security & RBAC Verification Suite
 *
 * Tests the EXACT local `firestore.rules` file using `@firebase/rules-unit-testing`
 * inside the Firebase Local Emulator Suite (NEVER touches production):
 *   firebase emulators:exec --only firestore "npx tsx tests/firestore.emulator.test.ts"
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

const OWNER_UID = 'owner_super_admin_001';
const ADMIN_WITH_LOGS_UID = 'admin_with_logs_002';
const ADMIN_NO_LOGS_UID = 'admin_no_logs_003';
const MOD_REPORTS_ONLY_UID = 'mod_reports_only_004';
const MOD_VERIFY_APPEALS_UID = 'mod_verify_appeals_005';
const USER_1_UID = 'user_regular_006';
const USER_2_UID = 'user_regular_007';
const SUSPENDED_UID = 'user_suspended_008';

function parseEmulatorHost(): { host: string; port: number } {
  const raw = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  const [host, portStr] = raw.split(':');
  return { host: host || '127.0.0.1', port: Number(portStr || 8080) };
}

async function main() {
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const { host, port } = parseEmulatorHost();

  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: 'vybe-emulator-security-test',
    firestore: {
      rules,
      host,
      port,
    },
  });

  let passed = 0;
  const check = async (label: string, fn: () => Promise<void>) => {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${label}`);
  };

  try {
    await testEnv.clearFirestore();

    // -----------------------------------------------------------------------
    // Contexts
    // -----------------------------------------------------------------------
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const unverifiedUserDb = testEnv
      .authenticatedContext(USER_1_UID, { email: 'u1@vybe.test', email_verified: false })
      .firestore();
    const unverifiedOwnerDb = testEnv
      .authenticatedContext(OWNER_UID, { email: 'owner@vybe.test', email_verified: false })
      .firestore();
    const ownerDb = testEnv
      .authenticatedContext(OWNER_UID, { email: 'owner@vybe.test', email_verified: true })
      .firestore();
    const adminWithLogsDb = testEnv
      .authenticatedContext(ADMIN_WITH_LOGS_UID, { email: 'admin1@vybe.test', email_verified: true })
      .firestore();
    const adminNoLogsDb = testEnv
      .authenticatedContext(ADMIN_NO_LOGS_UID, { email: 'admin2@vybe.test', email_verified: true })
      .firestore();
    const modReportsOnlyDb = testEnv
      .authenticatedContext(MOD_REPORTS_ONLY_UID, { email: 'mod1@vybe.test', email_verified: true })
      .firestore();
    const modVerifyAppealsDb = testEnv
      .authenticatedContext(MOD_VERIFY_APPEALS_UID, { email: 'mod2@vybe.test', email_verified: true })
      .firestore();
    const user1Db = testEnv
      .authenticatedContext(USER_1_UID, { email: 'u1@vybe.test', email_verified: true })
      .firestore();
    const user2Db = testEnv
      .authenticatedContext(USER_2_UID, { email: 'u2@vybe.test', email_verified: true })
      .firestore();
    const suspendedDb = testEnv
      .authenticatedContext(SUSPENDED_UID, { email: 'susp@vybe.test', email_verified: true })
      .firestore();

    console.log('Running VYBE Local Firestore Emulator Security & RBAC Tests...');

    // =======================================================================
    // 1. SUPER ADMIN INITIALIZATION SECURITY (BEFORE AUTHORITY EXISTS)
    // =======================================================================
    await check('Unauthenticated user cannot write /system/authority', async () => {
      await assertFails(
        setDoc(doc(anonDb, 'system', 'authority'), {
          superAdminUid: 'attacker',
          setupMethod: 'owner_provisioned',
          claimedAt: serverTimestamp(),
        })
      );
    });

    await check('Unverified user cannot claim /system/authority', async () => {
      await assertFails(
        setDoc(doc(unverifiedUserDb, 'system', 'authority'), {
          superAdminUid: USER_1_UID,
          setupMethod: 'owner_provisioned',
          claimedAt: serverTimestamp(),
        })
      );
    });

    await check('First verified regular user CANNOT claim /system/authority (closed client claim)', async () => {
      await assertFails(
        setDoc(doc(user1Db, 'system', 'authority'), {
          superAdminUid: USER_1_UID,
          setupMethod: 'owner_provisioned',
          claimedAt: serverTimestamp(),
        })
      );
    });

    await check('Client SDK cannot self-assign /admins before /system/authority exists', async () => {
      await assertFails(
        setDoc(doc(user1Db, 'admins', USER_1_UID), {
          uid: USER_1_UID,
          role: 'super_admin',
          permissions: ['manage_users'],
          grantedBy: USER_1_UID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    // Owner-controlled one-time initialization (simulating Firebase Console / Admin SDK)
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminSdkDb = ctx.firestore();
      const now = new Date();

      await setDoc(doc(adminSdkDb, 'system', 'authority'), {
        superAdminUid: OWNER_UID,
        setupMethod: 'owner_provisioned',
        claimedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'users', OWNER_UID), {
        uid: OWNER_UID,
        username: 'vybe_owner',
        displayName: 'VYBE Owner',
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        isVerified: true,
        isSuspended: false,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'users', USER_1_UID), {
        uid: USER_1_UID,
        username: 'creator_one',
        displayName: 'Creator One',
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        isVerified: false,
        isSuspended: false,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'users', USER_1_UID, 'private', 'info'), {
        uid: USER_1_UID,
        email: 'u1@vybe.test',
        language: 'en',
        theme: 'system',
        subscriptionTier: 'free',
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'users', USER_2_UID), {
        uid: USER_2_UID,
        username: 'creator_two',
        displayName: 'Creator Two',
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        isVerified: false,
        isSuspended: false,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'users', SUSPENDED_UID), {
        uid: SUSPENDED_UID,
        username: 'suspended_user',
        displayName: 'Suspended User',
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        isVerified: false,
        isSuspended: true,
        suspensionReason: 'Policy violation',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'admins', ADMIN_WITH_LOGS_UID), {
        uid: ADMIN_WITH_LOGS_UID,
        role: 'admin',
        permissions: ['manage_users', 'moderate_reports', 'view_audit_logs'],
        grantedBy: OWNER_UID,
        displayName: 'Admin Logs',
        username: 'admin_logs',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'admins', ADMIN_NO_LOGS_UID), {
        uid: ADMIN_NO_LOGS_UID,
        role: 'admin',
        permissions: ['manage_users', 'moderate_reports'],
        grantedBy: OWNER_UID,
        displayName: 'Admin NoLogs',
        username: 'admin_nologs',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'admins', MOD_REPORTS_ONLY_UID), {
        uid: MOD_REPORTS_ONLY_UID,
        role: 'moderator',
        permissions: ['moderate_reports'],
        grantedBy: OWNER_UID,
        displayName: 'Mod Reports',
        username: 'mod_reports',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'admins', MOD_VERIFY_APPEALS_UID), {
        uid: MOD_VERIFY_APPEALS_UID,
        role: 'moderator',
        permissions: ['review_verifications', 'review_appeals'],
        grantedBy: OWNER_UID,
        displayName: 'Mod Verify',
        username: 'mod_verify',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'audit_logs', 'log_seed_1'), {
        actorId: OWNER_UID,
        actorName: 'VYBE Owner',
        actorRole: 'super_admin',
        action: 'init_authority',
        targetType: 'role',
        targetId: OWNER_UID,
        summary: 'Seeded initial audit log',
        createdAt: now,
      });

      await setDoc(doc(adminSdkDb, 'posts', 'private_post_u1'), {
        authorId: USER_1_UID,
        authorName: 'Creator One',
        authorUsername: 'creator_one',
        type: 'text',
        content: 'Private journal post',
        privacy: 'private',
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'conversations', 'conv_u1_u2'), {
        participantIds: [USER_1_UID, USER_2_UID],
        lastMessage: 'Secret DM',
        lastMessageAt: now,
        createdAt: now,
      });

      await setDoc(doc(adminSdkDb, 'conversations', 'conv_u1_u2', 'messages', 'msg_1'), {
        senderId: USER_1_UID,
        text: 'Confidential message',
        read: false,
        createdAt: now,
      });

      await setDoc(doc(adminSdkDb, 'notifications', 'notif_u1'), {
        recipientId: USER_1_UID,
        actorId: USER_2_UID,
        type: 'like',
        message: 'Liked your post',
        read: false,
        createdAt: now,
      });

      await setDoc(doc(adminSdkDb, 'reports', 'report_1'), {
        reporterId: USER_1_UID,
        targetType: 'post',
        targetId: 'private_post_u1',
        reason: 'Spam',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'verification_requests', 'vreq_1'), {
        userId: USER_1_UID,
        displayName: 'Creator One',
        username: 'creator_one',
        category: 'Creator',
        reason: 'Official creator portfolio verification request',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'advertisements', 'ad_draft_1'), {
        sponsorName: 'Studio Co',
        title: 'Draft Ad Campaign',
        body: 'Pending approval ad copy',
        status: 'draft',
        impressions: 0,
        clicks: 0,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(adminSdkDb, 'app_settings', 'global'), {
        maintenanceMode: false,
        allowRegistrations: true,
        monetizationEnabled: true,
        updatedBy: OWNER_UID,
        updatedAt: now,
      });
    });

    await check('Owner with unverified email token is NOT granted Super Admin actions', async () => {
      await assertFails(
        setDoc(doc(unverifiedOwnerDb, 'admins', USER_2_UID), {
          uid: USER_2_UID,
          role: 'moderator',
          permissions: ['moderate_reports'],
          grantedBy: OWNER_UID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    await check('Even verified Super Admin cannot update or delete /system/authority from client SDK', async () => {
      await assertFails(
        updateDoc(doc(ownerDb, 'system', 'authority'), { superAdminUid: USER_1_UID })
      );
      await assertFails(deleteDoc(doc(ownerDb, 'system', 'authority')));
    });

    await check('Verified Super Admin CAN sync own /admins directory entry', async () => {
      await assertSucceeds(
        setDoc(doc(ownerDb, 'admins', OWNER_UID), {
          uid: OWNER_UID,
          role: 'super_admin',
          permissions: [
            'manage_users',
            'moderate_reports',
            'manage_content',
            'manage_ads',
            'manage_settings',
            'review_verifications',
            'review_appeals',
            'view_audit_logs',
          ],
          grantedBy: OWNER_UID,
          displayName: 'VYBE Owner',
          username: 'vybe_owner',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    // =======================================================================
    // 2. AUDIT LOG ACCESS ENFORCEMENT
    // =======================================================================
    await check('Moderator WITHOUT view_audit_logs CANNOT get /audit_logs/log_seed_1', async () => {
      await assertFails(getDoc(doc(modReportsOnlyDb, 'audit_logs', 'log_seed_1')));
    });

    await check('Moderator WITHOUT view_audit_logs CANNOT list /audit_logs', async () => {
      await assertFails(getDocs(collection(modReportsOnlyDb, 'audit_logs')));
    });

    await check('Admin WITHOUT view_audit_logs CANNOT get or list /audit_logs', async () => {
      await assertFails(getDoc(doc(adminNoLogsDb, 'audit_logs', 'log_seed_1')));
      await assertFails(getDocs(collection(adminNoLogsDb, 'audit_logs')));
    });

    await check('Admin WITH view_audit_logs CAN get and list /audit_logs', async () => {
      await assertSucceeds(getDoc(doc(adminWithLogsDb, 'audit_logs', 'log_seed_1')));
      const snap = await assertSucceeds(getDocs(collection(adminWithLogsDb, 'audit_logs')));
      assert.ok(snap.size >= 1);
    });

    await check('Super Admin CAN get and list /audit_logs', async () => {
      await assertSucceeds(getDoc(doc(ownerDb, 'audit_logs', 'log_seed_1')));
      await assertSucceeds(getDocs(collection(ownerDb, 'audit_logs')));
    });

    await check('Moderator CANNOT spoof actorRole=super_admin in /audit_logs', async () => {
      await assertFails(
        setDoc(doc(modReportsOnlyDb, 'audit_logs', 'log_spoof'), {
          actorId: MOD_REPORTS_ONLY_UID,
          actorName: 'Mod',
          actorRole: 'super_admin',
          action: 'spoof',
          targetType: 'report',
          targetId: 'report_1',
          summary: 'Attempted role spoof in audit log',
          createdAt: serverTimestamp(),
        })
      );
    });

    await check('Audit logs are immutable (even Super Admin cannot update or delete)', async () => {
      await assertFails(updateDoc(doc(ownerDb, 'audit_logs', 'log_seed_1'), { summary: 'tampered' }));
      await assertFails(deleteDoc(doc(ownerDb, 'audit_logs', 'log_seed_1')));
    });

    // =======================================================================
    // 3. RBAC & ANTI-PRIVILEGE ESCALATION ACROSS COLLECTIONS
    // =======================================================================
    await check('Regular user CANNOT create /admins record for self', async () => {
      await assertFails(
        setDoc(doc(user1Db, 'admins', USER_1_UID), {
          uid: USER_1_UID,
          role: 'admin',
          permissions: ['manage_users'],
          grantedBy: USER_1_UID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    await check('Admin CANNOT self-escalate permissions or role to super_admin', async () => {
      await assertFails(
        updateDoc(doc(adminNoLogsDb, 'admins', ADMIN_NO_LOGS_UID), {
          role: 'super_admin',
          permissions: ['manage_users', 'view_audit_logs'],
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(adminNoLogsDb, 'admins', ADMIN_NO_LOGS_UID), {
          permissions: ['manage_users', 'moderate_reports', 'view_audit_logs'],
          updatedAt: serverTimestamp(),
        })
      );
    });

    await check('Admin CANNOT grant roles to another user or delete Super Admin', async () => {
      await assertFails(
        setDoc(doc(adminWithLogsDb, 'admins', USER_2_UID), {
          uid: USER_2_UID,
          role: 'moderator',
          permissions: ['moderate_reports'],
          grantedBy: ADMIN_WITH_LOGS_UID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(deleteDoc(doc(adminWithLogsDb, 'admins', OWNER_UID)));
    });

    await check('Admin with manage_users CANNOT suspend Super Admin', async () => {
      await assertFails(
        updateDoc(doc(adminWithLogsDb, 'users', OWNER_UID), {
          isSuspended: true,
          suspensionReason: 'Hostile takeover attempt',
          updatedAt: serverTimestamp(),
        })
      );
    });

    await check('Super Admin CAN grant, update, and revoke moderator/admin roles (with valid permission allowlist)', async () => {
      await assertFails(
        setDoc(doc(ownerDb, 'admins', USER_2_UID), {
          uid: USER_2_UID,
          role: 'moderator',
          permissions: ['invalid_perm_xyz'],
          grantedBy: OWNER_UID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        setDoc(doc(ownerDb, 'admins', USER_2_UID), {
          uid: USER_2_UID,
          role: 'moderator',
          permissions: ['moderate_reports'],
          grantedBy: OWNER_UID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        updateDoc(doc(ownerDb, 'admins', USER_2_UID), {
          role: 'admin',
          permissions: ['moderate_reports', 'manage_content'],
          grantedBy: OWNER_UID,
          updatedAt: serverTimestamp(),
        })
      );
      await assertSucceeds(deleteDoc(doc(ownerDb, 'admins', USER_2_UID)));
    });

    await check('Moderator without review_verifications CANNOT list/get/approve verification_requests', async () => {
      await assertFails(getDocs(collection(modReportsOnlyDb, 'verification_requests')));
      await assertFails(getDoc(doc(modReportsOnlyDb, 'verification_requests', 'vreq_1')));
      await assertFails(
        updateDoc(doc(modReportsOnlyDb, 'verification_requests', 'vreq_1'), {
          status: 'approved',
          reviewedBy: MOD_REPORTS_ONLY_UID,
          updatedAt: serverTimestamp(),
        })
      );
    });

    await check('Moderator WITH review_verifications CAN list, approve verification_requests, and verify user', async () => {
      await assertSucceeds(getDocs(collection(modVerifyAppealsDb, 'verification_requests')));
      await assertSucceeds(
        updateDoc(doc(modVerifyAppealsDb, 'verification_requests', 'vreq_1'), {
          status: 'approved',
          reviewedBy: MOD_VERIFY_APPEALS_UID,
          updatedAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        updateDoc(doc(modVerifyAppealsDb, 'users', USER_1_UID), {
          isVerified: true,
          updatedAt: serverTimestamp(),
        })
      );
    });

    await check('Suspended user CAN create own appeal, CANNOT self-approve; mod without review_appeals CANNOT list; mod with review_appeals CAN approve and restore user', async () => {
      await assertSucceeds(
        setDoc(doc(suspendedDb, 'appeals', 'apl_1'), {
          userId: SUSPENDED_UID,
          targetType: 'account_suspension',
          targetId: SUSPENDED_UID,
          reason: 'Mistaken spam flag',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(suspendedDb, 'appeals', 'apl_1'), {
          status: 'approved',
          reviewedBy: SUSPENDED_UID,
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(getDocs(collection(modReportsOnlyDb, 'appeals')));
      await assertSucceeds(getDocs(collection(modVerifyAppealsDb, 'appeals')));
      await assertSucceeds(
        updateDoc(doc(modVerifyAppealsDb, 'appeals', 'apl_1'), {
          status: 'approved',
          reviewedBy: MOD_VERIFY_APPEALS_UID,
          updatedAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        updateDoc(doc(modVerifyAppealsDb, 'users', SUSPENDED_UID), {
          isSuspended: false,
          suspensionReason: '',
          updatedAt: serverTimestamp(),
        })
      );
    });

    await check('Scoped admin boundaries: mod without manage_ads / manage_settings / private PII / DMs is blocked', async () => {
      await assertFails(getDocs(collection(modReportsOnlyDb, 'advertisements')));
      await assertFails(getDoc(doc(modReportsOnlyDb, 'advertisements', 'ad_draft_1')));
      await assertFails(
        setDoc(doc(modReportsOnlyDb, 'app_settings', 'global'), {
          maintenanceMode: true,
          allowRegistrations: false,
          monetizationEnabled: false,
          updatedBy: MOD_REPORTS_ONLY_UID,
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(getDoc(doc(adminWithLogsDb, 'users', USER_1_UID, 'private', 'info')));
      await assertFails(getDocs(collection(adminWithLogsDb, 'users', USER_1_UID, 'private')));
      await assertFails(getDoc(doc(adminWithLogsDb, 'conversations', 'conv_u1_u2')));
      await assertFails(getDocs(collection(adminWithLogsDb, 'conversations')));
      await assertFails(getDocs(collection(adminWithLogsDb, 'notifications')));
      await assertFails(getDocs(collection(modReportsOnlyDb, 'admins')));
    });

    // =======================================================================
    // 4. DIRTY DOZEN + CORE SOCIAL FLOWS
    // =======================================================================
    await check('DD-01 Shadow field injection on user create rejected', async () => {
      await assertFails(
        setDoc(doc(user2Db, 'users', 'user_shadow'), {
          uid: 'user_shadow',
          username: 'shadow_u',
          displayName: 'Shadow',
          followersCount: 0,
          followingCount: 0,
          postsCount: 0,
          isVerified: false,
          isSuspended: false,
          isAdmin: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    await check('DD-02 Self-verification and self-unsuspend escalation on user update rejected', async () => {
      await assertFails(
        updateDoc(doc(user2Db, 'users', USER_2_UID), {
          isVerified: true,
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(user1Db, 'users', USER_1_UID), {
          isSuspended: true,
          updatedAt: serverTimestamp(),
        })
      );
    });

    await check('DD-04 Cross-user PII read rejected', async () => {
      await assertFails(getDoc(doc(user2Db, 'users', USER_1_UID, 'private', 'info')));
    });

    await check('DD-05 Author spoofing on post create rejected', async () => {
      await assertFails(
        setDoc(doc(user2Db, 'posts', 'post_spoof'), {
          authorId: USER_1_UID,
          authorName: 'Creator One',
          authorUsername: 'creator_one',
          type: 'text',
          content: 'Spoofed post',
          privacy: 'public',
          likesCount: 0,
          commentsCount: 0,
          sharesCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    await check('DD-06 Invalid ID poisoning & DD-07 unbounded mediaUrls rejected', async () => {
      await assertFails(
        setDoc(doc(user1Db, 'posts', 'invalid$id'), {
          authorId: USER_1_UID,
          authorName: 'Creator One',
          authorUsername: 'creator_one',
          type: 'text',
          content: 'Bad ID',
          privacy: 'public',
          likesCount: 0,
          commentsCount: 0,
          sharesCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(user1Db, 'posts', 'post_7_imgs'), {
          authorId: USER_1_UID,
          authorName: 'Creator One',
          authorUsername: 'creator_one',
          type: 'multi_image',
          content: 'Too many images',
          mediaUrls: ['1', '2', '3', '4', '5', '6', '7'],
          privacy: 'public',
          likesCount: 0,
          commentsCount: 0,
          sharesCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    await check('DD-08 Private post read & DD-09 DM eavesdropping & DD-10 notif scraping rejected', async () => {
      await assertFails(getDoc(doc(user2Db, 'posts', 'private_post_u1')));
      await assertSucceeds(getDoc(doc(user1Db, 'conversations', 'conv_u1_u2', 'messages', 'msg_1')));
      await assertFails(getDoc(doc(modReportsOnlyDb, 'conversations', 'conv_u1_u2', 'messages', 'msg_1')));
      await assertFails(getDocs(collection(user2Db, 'notifications')));
    });

    await check('DD-11 Non-admin ad creation & DD-12 reporter tampering rejected', async () => {
      await assertFails(
        setDoc(doc(user1Db, 'advertisements', 'ad_user'), {
          sponsorName: 'Evil Ad',
          title: 'Unauthorized',
          body: 'Unauthorized sponsored post',
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(user1Db, 'reports', 'report_1'), {
          status: 'resolved',
          updatedAt: serverTimestamp(),
        })
      );
    });

    await check('Legitimate user post creation, comment, follow, and public feed query succeed', async () => {
      await assertSucceeds(
        setDoc(doc(user1Db, 'posts', 'post_valid_1'), {
          authorId: USER_1_UID,
          authorName: 'Creator One',
          authorUsername: 'creator_one',
          type: 'text',
          content: 'Hello VYBE from emulator test!',
          privacy: 'public',
          likesCount: 0,
          commentsCount: 0,
          sharesCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        getDocs(query(collection(user2Db, 'posts'), where('privacy', '==', 'public')))
      );
      await assertSucceeds(
        setDoc(doc(user2Db, 'posts', 'post_valid_1', 'comments', 'cmt_1'), {
          authorId: USER_2_UID,
          authorName: 'Creator Two',
          authorUsername: 'creator_two',
          content: 'Nice post!',
          createdAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        setDoc(doc(user2Db, 'follows', `${USER_2_UID}_${USER_1_UID}`), {
          followerId: USER_2_UID,
          followingId: USER_1_UID,
          createdAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        getDocs(query(collection(user1Db, 'notifications'), where('recipientId', '==', USER_1_UID)))
      );
    });

    await check('Cross-user profile read, edit, public/private profile post queries, and follow lists succeed with rules', async () => {
      await assertSucceeds(getDoc(doc(user2Db, 'users', USER_1_UID)));
      await assertSucceeds(
        updateDoc(doc(user1Db, 'users', USER_1_UID), {
          displayName: 'Creator One Updated',
          bio: 'Updated creator bio',
          photoURL: '',
          coverURL: '',
          isPrivateAccount: true,
          updatedAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        getDocs(
          query(
            collection(user2Db, 'posts'),
            where('authorId', '==', USER_1_UID),
            where('privacy', '==', 'public'),
            orderBy('createdAt', 'desc'),
            limit(20)
          )
        )
      );
      await assertFails(
        getDocs(query(collection(user2Db, 'posts'), where('authorId', '==', USER_1_UID)))
      );
      await assertSucceeds(
        getDocs(query(collection(user2Db, 'follows'), where('followingId', '==', USER_1_UID), limit(50)))
      );
      await assertSucceeds(
        getDocs(query(collection(user2Db, 'follows'), where('followerId', '==', USER_1_UID), limit(50)))
      );
    });

    await check('Multi-user comment transaction create, read sync, cross-user delete block, and owner delete succeed', async () => {
      const postRef2 = doc(user2Db, 'posts', 'post_valid_1');
      const cmtRef2 = doc(user2Db, 'posts', 'post_valid_1', 'comments', 'cmt_tx_2');
      await assertSucceeds(
        runTransaction(user2Db, async (tx) => {
          const postSnap = await tx.get(postRef2);
          const count = Number(postSnap.data()?.commentsCount ?? 0);
          tx.set(cmtRef2, {
            authorId: USER_2_UID,
            authorName: 'Creator Two',
            authorUsername: 'creator_two',
            content: 'Transactional cross-user comment',
            createdAt: serverTimestamp(),
          });
          tx.update(postRef2, {
            commentsCount: count + 1,
            updatedAt: serverTimestamp(),
          });
        })
      );

      const commentsSnap = await assertSucceeds(
        getDocs(
          query(
            collection(user1Db, 'posts', 'post_valid_1', 'comments'),
            orderBy('createdAt', 'desc'),
            limit(100)
          )
        )
      );
      assert.ok(commentsSnap.docs.some((d) => d.id === 'cmt_tx_2'));

      // User 1 did not author cmt_tx_2 and is not a moderator -> cannot delete User 2's comment
      await assertFails(deleteDoc(doc(user1Db, 'posts', 'post_valid_1', 'comments', 'cmt_tx_2')));

      // User 2 deletes own comment and decrements commentsCount via transaction
      await assertSucceeds(
        runTransaction(user2Db, async (tx) => {
          const [cmtSnap, postSnap] = await Promise.all([tx.get(cmtRef2), tx.get(postRef2)]);
          assert.equal(cmtSnap.exists(), true);
          const count = Number(postSnap.data()?.commentsCount ?? 0);
          tx.delete(cmtRef2);
          tx.update(postRef2, {
            commentsCount: Math.max(0, count - 1),
            // Match the production deletePostComment transaction: the rules
            // use this ID to verify that the corresponding comment is removed.
            lastCommentId: 'cmt_tx_2',
            updatedAt: serverTimestamp(),
          });
        })
      );

      const postAfter = await getDoc(doc(user1Db, 'posts', 'post_valid_1'));
      assert.equal(postAfter.data()?.commentsCount, 0);
    });

    await check('Legacy user doc without isSuspended field can read profiles, list users, and create comments', async () => {
      const legacyUid = 'legacy_mobile_user_009';
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminSdkDb = ctx.firestore();
        await setDoc(doc(adminSdkDb, 'users', legacyUid), {
          uid: legacyUid,
          username: 'legacy_user',
          displayName: 'Legacy User',
          followersCount: 0,
          followingCount: 0,
          postsCount: 0,
          isVerified: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      });
      const legacyDb = testEnv
        .authenticatedContext(legacyUid, { email: 'legacy@vybe.test', email_verified: true })
        .firestore();
      await assertSucceeds(getDoc(doc(legacyDb, 'users', USER_1_UID)));
      await assertSucceeds(getDocs(collection(legacyDb, 'users')));
      await assertSucceeds(
        setDoc(doc(legacyDb, 'posts', 'post_valid_1', 'comments', 'cmt_legacy_1'), {
          authorId: legacyUid,
          authorName: 'Legacy User',
          authorUsername: 'legacy_user',
          content: 'Comment from legacy account',
          createdAt: serverTimestamp(),
        })
      );
    });

    await check('Two regular users can check, create, open, and exchange DMs while non-participants are denied', async () => {
      const convId = [USER_1_UID, USER_2_UID].sort().join('_');
      const nonParticipantDb = testEnv
        .authenticatedContext('outsider_user_010', { email: 'outsider@vybe.test', email_verified: true })
        .firestore();

      // Non-participant CANNOT probe or read a conversation they are not part of
      await assertFails(getDoc(doc(nonParticipantDb, 'conversations', convId)));

      // Regular participant CAN check non-existent deterministic conversation (returns exists: false)
      const beforeSnap = await assertSucceeds(getDoc(doc(user1Db, 'conversations', convId)));
      assert.equal(beforeSnap.exists(), false);

      // Regular user 1 creates conversation with regular user 2
      await assertSucceeds(
        setDoc(doc(user1Db, 'conversations', convId), {
          participantIds: [USER_1_UID, USER_2_UID].sort(),
          participantSummary: {
            [USER_1_UID]: { displayName: 'Creator One', username: 'creator_one', photoURL: '' },
            [USER_2_UID]: { displayName: 'Creator Two', username: 'creator_two', photoURL: '' },
          },
          lastMessage: '',
          lastSenderId: USER_1_UID,
          unreadBy: [],
          lastMessageAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        })
      );

      // Both regular participants can read and list their conversation
      const snapForU2 = await assertSucceeds(getDoc(doc(user2Db, 'conversations', convId)));
      assert.equal(snapForU2.exists(), true);
      const listForU2 = await assertSucceeds(
        getDocs(query(collection(user2Db, 'conversations'), where('participantIds', 'array-contains', USER_2_UID)))
      );
      assert.ok(listForU2.docs.some((d) => d.id === convId));

      // Non-participant still CANNOT read conversation or messages
      await assertFails(getDoc(doc(nonParticipantDb, 'conversations', convId)));
      await assertFails(getDocs(collection(nonParticipantDb, 'conversations', convId, 'messages')));

      // Both participants can send and read messages in real time
      await assertSucceeds(
        setDoc(doc(user1Db, 'conversations', convId, 'messages', 'msg_u1_1'), {
          senderId: USER_1_UID,
          text: 'Hey from User 1!',
          read: false,
          createdAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        updateDoc(doc(user1Db, 'conversations', convId), {
          lastMessage: 'Hey from User 1!',
          lastSenderId: USER_1_UID,
          lastMessageAt: serverTimestamp(),
          unreadBy: [USER_2_UID],
        })
      );
      await assertSucceeds(
        setDoc(doc(user2Db, 'conversations', convId, 'messages', 'msg_u2_1'), {
          senderId: USER_2_UID,
          text: 'Hey back from User 2!',
          read: false,
          createdAt: serverTimestamp(),
        })
      );
      const msgsSnap = await assertSucceeds(
        getDocs(collection(user1Db, 'conversations', convId, 'messages'))
      );
      assert.equal(msgsSnap.size, 2);

      // Suspended user cannot start conversations or send messages
      const suspConvId = [SUSPENDED_UID, USER_2_UID].sort().join('_');
      await assertFails(
        setDoc(doc(suspendedDb, 'conversations', suspConvId), {
          participantIds: [SUSPENDED_UID, USER_2_UID].sort(),
          lastMessage: '',
          lastSenderId: SUSPENDED_UID,
          unreadBy: [],
          lastMessageAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        })
      );
    });

    console.log(`\nPASS: ${passed} local Firestore Emulator security test suites verified against firestore.rules.`);
  } finally {
    await testEnv.cleanup();
  }
}

main().catch((err) => {
  console.error('Local Firestore Emulator test failed:', err);
  process.exit(1);
});
