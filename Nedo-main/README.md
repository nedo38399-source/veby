# VYBE — Connect. Create. Discover.

## Architecture & Build Paths (Web PWA vs. Native Mobile)
**VYBE** consists of two clearly separated client targets sharing the same Firebase backend (`gen-lang-client-0618182643`, Firestore database `ai-studio-c782c40c-5e9d-478c-908e-5db1444dfd50`):

1. **Web & Installable PWA (Repository Root `/`)**
   - Built with **React 19, TypeScript, Tailwind CSS v4, Vite, Firebase Auth, and Cloud Firestore**.
   - Runs as the primary web application and installable Progressive Web App (`vite-plugin-pwa`).
2. **Intended Native Mobile Build Path: Flutter (`/flutter_app`)**
   - **Flutter (`/flutter_app`) is the intended native Android & iOS build path** for VYBE.
   - Do not mix Capacitor plugins into this repo unless you specifically decide to abandon Flutter and wrap `dist/` in a WebView shell instead (see `ANDROID_IOS_BUILD.md` for that optional alternative).
   - See `MOBILE_SETUP_GUIDE.md` for Flutter SDK, Android/iOS toolchain, and `flutterfire configure` instructions.

## Project Structure
- `firebase-blueprint.json` — Entity schemas & Firestore collection paths.
- `firestore.rules` — Hardened ABAC/RBAC Firestore security rules.
- `firestore.indexes.json` — Composite query indexes.
- `firebase.json` — Local Firebase Emulator configuration for `firestore.rules`.
- `tests/firestore.emulator.test.ts` — Local Firestore Emulator security & RBAC test suite (`npm run test:emulator`).
- `tests/vybe-fixes.test.ts` — Algorithm, localization, and structural unit checks (`npm run test:unit`).
- `firestore.rules.test.ts` — Live Firebase Auth & currently deployed Firestore smoke probe (`npm run test:rules-live`).
- `security_spec.md` — Security invariants & Dirty Dozen threat specs.
- `flutter_app/` — Native Flutter Android & iOS application.

## Installation, Checks & Local Testing
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the Web dev server on port `3000`:
   ```bash
   npm run dev
   ```
3. Run TypeScript, ESLint security rules, unit checks, and **local Firestore Emulator security tests** (Java 21+ required):
   ```bash
   npm run lint
   npx eslint firestore.rules
   npm run test:unit
   npm run test:emulator
   ```
   *(Note: `npm run test:rules-live` only probes the currently deployed Firebase endpoints and rules; always run `npm run test:emulator` to test local edits to `firestore.rules`.)*
4. Build production Web bundle:
   ```bash
   npm run build
   ```

## Owner-Controlled Super Admin Initialization (Zero Client Claim)
Client SDKs are **strictly forbidden** from creating or modifying `/system/authority` (`allow list, create, update, delete: if false;` in `firestore.rules`), and no `VITE_*` browser variable is used as an authorization boundary.

To bind Super Admin to your explicit Firebase Auth UID once:
1. Deploy your rules and indexes (`firebase deploy --only firestore:rules,firestore:indexes`).
2. Sign in to VYBE with your verified owner account and copy your Firebase Auth **UID** (shown in **Settings -> Platform Authority** or **Firebase Console -> Authentication -> Users**).
3. Open **Firebase Console -> Firestore Database -> `ai-studio-c782c40c-5e9d-478c-908e-5db1444dfd50`** (or run a privileged Firebase Admin SDK script locally using Application Default Credentials — never commit service account keys) and create:
   - Document `/system/authority`:
     - `superAdminUid` (string): `<YOUR_FIREBASE_AUTH_UID>`
     - `setupMethod` (string): `"owner_provisioned"` (or `"admin_sdk"`)
     - `claimedAt` (timestamp): current server time
   - Optional directory entry `/admins/<YOUR_FIREBASE_AUTH_UID>` (or click **Sync Super Admin Staff Entry** once in Settings while signed in as that verified UID):
     - `uid`: `<YOUR_FIREBASE_AUTH_UID>`
     - `role`: `"super_admin"`
     - `permissions`: `["manage_users","moderate_reports","manage_content","manage_ads","manage_settings","review_verifications","review_appeals","view_audit_logs"]`
     - `grantedBy`: `<YOUR_FIREBASE_AUTH_UID>`
     - `createdAt`, `updatedAt` (timestamp)
4. From that point forward, `isSuperAdmin()` in `firestore.rules` enforces that only your verified `request.auth.uid` can appoint/revoke `admin` and `moderator` roles in `/admins/{uid}`.

## Authentication Provider Setup
Google Sign-In is configured automatically. To enable **Email/Password** and **Apple Sign-In**:
1. Open Firebase Console -> **Authentication** -> **Sign-in method**.
2. Enable **Email/Password** and **Apple** (with your Apple Services ID / Team ID / Key).
