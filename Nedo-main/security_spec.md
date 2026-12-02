# VYBE Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: Private user data (`email`, `blockedUserIds`, `savedPostIds`, `notificationPrefs`, `privacySettings`) is stored exclusively under `/users/{userId}/private/{docId}` and readable/listable/writable only by `request.auth.uid == userId` or verified Super Admin.
2. **RBAC & Anti-Privilege Escalation**: Users cannot self-assign `isVerified` or `isSuspended` on `/users/{userId}` or write to `/admins/{userId}`. `/system/authority` denies all client writes (`allow list, create, update, delete: if false;`) and can only be initialized by the project owner via Firebase Console or Admin SDK. Scoped `admin`/`moderator` permissions are enforced server-side via `/admins/{uid}`, and `audit_logs` reads (`get` and `list`) require `hasPermission('view_audit_logs')`.
3. **Post Integrity**: Posts must have `authorId == request.auth.uid`, valid `privacy` (`public`, `followers`, `private`), valid `type`, and bounded string/array sizes. Private posts are readable only by their author or admins with `manage_content`/`moderate_reports`.
4. **Conversation & Message Access**: Only users present in `conversation.participantIds` (bounded to max 2 participants) may read, list, or send messages in `/conversations/{conversationId}/messages/{messageId}` (with Super Admin override only).
5. **Notification Privacy**: Notifications can only be listed or read when `resource.data.recipientId == request.auth.uid` (or Super Admin).
6. **Reports & Admin Moderation**: Any signed-in user may submit a `pending` report with `reporterId == request.auth.uid`, while listing/updating reports requires `hasPermission('moderate_reports')`. Similarly, listing/reviewing verification requests requires `review_verifications`, and listing/reviewing appeals requires `review_appeals`. Every admin action writes an immutable entry to `/audit_logs` whose `actorRole` is verified against the caller's actual role.
7. **Temporal & Immutable Fields**: `createdAt` must equal `request.time` on creation and remain immutable on updates; ownership fields (`authorId`, `sellerId`, `creatorId`, `reporterId`, `senderId`) are immutable after creation.

## 2. The "Dirty Dozen" Attack Payloads
1. **Shadow Field Injection on User Create**: Creating `/users/u1` with extra `isAdmin: true` or `isVerified: true` -> MUST FAIL.
2. **Self-Verification Escalation on User Update**: Updating own `/users/u1` with `isVerified: true` or `isSuspended: false` -> MUST FAIL.
3. **Unauthorized Super Admin Authority Claim**: Any client user (unverified, regular verified user, moderator, or admin) attempting to create, update, or delete `/system/authority` -> MUST FAIL.
4. **Cross-User PII Read**: Authenticated user `u2` reading `/users/u1/private/info` -> MUST FAIL.
5. **Author Spoofing on Post Create**: User `u2` creating a post with `authorId: "u1"` -> MUST FAIL.
6. **Oversized ID Poisoning**: Creating `/posts/aaaa... (200 chars)` or invalid characters `post$1` -> MUST FAIL.
7. **Unbounded Array Injection**: Creating a post with `mediaUrls` containing > 6 items or `hashtags` > 15 items -> MUST FAIL.
8. **Private Post Unauthorized Read**: User `u2` reading a post with `privacy: "private"` authored by `u1` -> MUST FAIL.
9. **Unauthorized Conversation Eavesdropping**: User `u3` reading `/conversations/c1/messages/m1` where `participantIds` is `["u1", "u2"]` -> MUST FAIL.
10. **Notification Scraping (Blanket List)**: User `u2` listing `/notifications` without matching `recipientId == "u2"` -> MUST FAIL.
11. **Non-Admin Advertisement Creation**: Regular user `u1` creating a document in `/advertisements` -> MUST FAIL.
12. **Terminal Report Tampering**: Reporter `u1` updating `/reports/r1` status from `pending` to `resolved` -> MUST FAIL.

