# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 4

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Super Admin Bootstrap | `firestore.rules`, `src/context/AuthContext.tsx`, `src/lib/firebase.ts`, `.env.example` | 396 | Any first verified email user could write `/system/authority` when `VITE_SUPER_ADMIN_UID` was unset, and `VITE_*` client config cannot enforce server authorization. | Critical | Fixed | Locked `/system/authority` against all client writes (`allow list, create, update, delete: if false;`), removed `VITE_SUPER_ADMIN_UID` and client claim logic, and bound Super Admin to owner-provisioned `/system/authority` verified by UID and `email_verified`. |
| Audit Log List Access | `firestore.rules` | 440 | `/audit_logs` checked `hasPermission('view_audit_logs')` on `get` but fell back to `isAdminRecordExists()` on `list`, allowing staff without `view_audit_logs` to query audit logs. | High | Fixed | Updated both `allow get` and `allow list` on `/audit_logs` to require `hasPermission('view_audit_logs')`, and enforced caller `actorRole` matching on `create`. |
| Administrative & Private List Scope | `firestore.rules` | 450 | Several `allow list` rules (`admins`, `verification_requests`, `appeals`, `users/private`, `conversations`, `notifications`, `reports`, `advertisements`, `app_settings`, `subscriptions`) used `isAdminRecordExists()` instead of scoped permissions or Super Admin, and `manage_users` could target the Super Admin profile. | High | Fixed | Scoped every `allow list` rule to its exact permission (`review_verifications`, `review_appeals`, `moderate_reports`, `manage_ads`, `manage_settings`, `manage_users`) or `isSuperAdmin()`, validated permission allowlists on `/admins`, and blocked non-SuperAdmin staff from modifying the Super Admin user record. |
| Rules Verification Scope | `firestore.rules.test.ts`, `tests/firestore.emulator.test.ts` | 1 | Security assertions ran only unauthenticated live probes against currently deployed rules rather than testing local `firestore.rules` across authenticated roles. | Medium | Fixed | Separated `firestore.rules.test.ts` as a live connectivity probe and added `tests/firestore.emulator.test.ts` using `@firebase/rules-unit-testing` against the local Firestore Emulator. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Super Admin Immutability | `firestore.rules` | `/system/authority` rejects all client writes/updates/deletes and requires verified email + matching `superAdminUid` for all Super Admin checks. |
| Role Escalation Prevention | `firestore.rules` | Only verified Super Admin can create, update, or delete `/admins/{uid}` entries for other staff (`admin`/`moderator`), and staff cannot edit or elevate their own role or permissions. |
| PII & Messaging Isolation | `firestore.rules` | `/users/{uid}/private/*`, `/conversations/*`, and `/notifications/*` allow `get` and `list` only for the owner/participants or Super Admin. |
| Credential Boundaries | `.env.example`, `flutter_app/lib/firebase_options.dart` | No hardcoded secrets or native mobile credentials; native Android/iOS IDs remain explicit placeholders until `flutterfire configure` runs locally. |

## PoC Verification

### 1. Unauthorized First-User Super Admin Claim Blocked

#### Summary
| Field | Value |
|---|---|
| Issue Type | Broken Authorization / Client-Side Privilege Bootstrap |
| Impact | Critical |
| Affected File | `firestore.rules:395` |
| Test Scenario | Authenticated, email-verified regular user `user_regular_006` attempts `setDoc(doc(db, 'system', 'authority'), { superAdminUid: 'user_regular_006', setupMethod: 'owner_provisioned', claimedAt: serverTimestamp() })` before any authority record exists. |

#### How It Was Fixed
Removed the client `allow create` branch on `/system/{docId}` in `firestore.rules` so `/system/authority` can only be initialized by the project owner via Firebase Console or a privileged Admin SDK session, and removed `VITE_SUPER_ADMIN_UID` and client claim calls from `src/lib/firebase.ts` and `src/context/AuthContext.tsx`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Verified user calls `setDoc` on `/system/authority` via client SDK | Write arrives at `match /system/{docId}` |
| 2 | `firestore.rules:397` evaluates `allow list, create, update, delete: if false;` | Denied unconditionally |
| 3 | Local Firestore Emulator returns `PERMISSION_DENIED` (`assertFails` passes) | **Handled Safely** |

#### Conclusion
**Fix Verified** - No client account (first or subsequent, verified or unverified) can self-assign Super Admin authority via `/system/authority`.

---

### 2. Audit Log Listing Without `view_audit_logs` Permission Blocked

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Granular Permission Check on Collection List |
| Impact | High |
| Affected File | `firestore.rules:438` |
| Test Scenario | Authenticated moderator (`moderate_reports` only) and admin (`manage_users`, `moderate_reports`, missing `view_audit_logs`) attempt `getDocs(collection(db, 'audit_logs'))` and `getDoc(doc(db, 'audit_logs', 'log_seed_1'))`. |

#### How It Was Fixed
Replaced `allow list: if isAdminRecordExists();` with `allow list: if hasPermission('view_audit_logs');` in `firestore.rules` and verified caller `actorRole` on `create`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Staff account without `view_audit_logs` executes `getDocs` on `/audit_logs` | Query enters `match /audit_logs/{logId}` `allow list` |
| 2 | `hasPermission('view_audit_logs')` checks `isSuperAdmin()` (false) then `/admins/{uid}.data.permissions` (false) | Evaluates to `false` |
| 3 | Local Firestore Emulator rejects query with `PERMISSION_DENIED`, while admin with `view_audit_logs` succeeds | **Handled Safely** |

#### Conclusion
**Fix Verified** - Moderators and admins without explicit `view_audit_logs` permission can neither `get` nor `list` audit logs.
