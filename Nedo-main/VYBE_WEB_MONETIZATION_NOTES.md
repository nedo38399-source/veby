# VYBE web notifications and monetization update

## Included in this patch

- Added a first-visit browser notification opt-in card for signed-in users. The browser permission request is only made after the user presses the Allow button, and the choice is remembered per account on that browser.
- New VYBE in-app notifications can now trigger browser notifications while the VYBE web app is running and the browser has granted permission. The initial notification snapshot is intentionally ignored so old notifications are not replayed as new alerts.
- Active sponsored campaigns are now inserted into the feed after every five posts. Ads are labeled Sponsored, use the existing campaign content and destination URL, and record an impression only after at least half of the ad card enters the viewport. Click tracking remains in place.
- Existing admin campaign creation, pause/resume, and analytics were retained.

## Important limitations / next setup

- This is browser notification permission plus foreground/background-tab notifications while the page remains running. Delivery when the browser/site is fully closed is NOT enabled yet. That requires Firebase Cloud Messaging Web Push, a VAPID public key, a compatible service-worker integration, secure token storage, and a trusted server-side sender (for example Firebase Cloud Functions). No private server key should be placed in frontend code.
- The sponsored campaigns are direct/sold-by-admin ads, not Google AdSense. They do not automatically generate Google revenue. AdSense requires separate account/site approval and its own policy setup.
- No Firebase production configuration, Firestore rules, or deployed data were changed.

## Verification

- Source-level checks were performed on the changed components and ad permission rules.
- `npm install --no-audit --no-fund` timed out in this environment, so TypeScript build and automated tests could not be run here. Do not treat this ZIP as a fully build-verified release until dependencies are installed and `npm run lint` / `npm run build` pass.


## Web push registration update
- Added `src/services/webPush.ts` to request an FCM browser token only after the user grants Notification permission.
- Added `public/fcm/firebase-messaging-sw.js` (separate `/fcm/` scope to avoid replacing the existing PWA service worker) for background notification display and click-through navigation.
- Added owner-only Firestore rules for `/pushTokens/{uid}_web`; tokens are not readable from client SDKs.
- Configure `VITE_FIREBASE_VAPID_KEY` in the Vercel project environment and redeploy. Obtain it from Firebase Console > Project settings > Cloud Messaging > Web Push certificates.
- Added `api/send-push.ts`, a Vercel serverless sender. It verifies the caller's Firebase ID token, checks that the caller owns the notification, and uses an idempotent `pushAttemptedAt` claim before sending to the recipient's registered web token. The client never receives the service-account private key.
- Configure `FIREBASE_SERVICE_ACCOUNT_JSON`, `FIREBASE_DATABASE_ID`, and `VYBE_PUBLIC_APP_URL` as server-only Vercel environment variables. Store the complete service-account JSON only in Vercel's encrypted environment settings; never commit it or paste it into chat. Enable the Firebase Cloud Messaging API for the project.
- Automatic push is attempted for notifications created through `createNotification`. Other code paths that write notification documents directly need to be routed through this service before they send push alerts.


## Required one-time setup before background push can work
1. In Firebase Console, open Project settings > Cloud Messaging > Web Push certificates and create/copy the public VAPID key.
2. In Vercel > Project > Settings > Environment Variables, add `VITE_FIREBASE_VAPID_KEY` with that public key.
3. In Firebase Console > Project settings > Service accounts, generate a service-account JSON key. Add its complete JSON as the server-only Vercel variable `FIREBASE_SERVICE_ACCOUNT_JSON`. Do not add a `VITE_` prefix, do not commit it, and do not send it in chat.
4. Add `FIREBASE_DATABASE_ID=ai-studio-c782c40c-5e9d-478c-908e-5db1444dfd50` and `VYBE_PUBLIC_APP_URL=https://vybe-social-gamma.vercel.app` in Vercel. Enable the Firebase Cloud Messaging API in Google Cloud for this Firebase project.
5. Publish the updated `firestore.rules` from this project in Firebase Console (Firestore Database > Rules), then redeploy the Vercel project. The rules addition permits each signed-in user to write only their own web push token; token documents are not readable through the client SDK.
6. Test with two accounts in supported HTTPS browsers. The recipient must have granted permission and registered a browser token. iOS browser push generally requires the web app to be installed to the Home Screen on supported iOS versions.

The code sends push attempts for notifications created through `createNotification`. Some older direct notification writes elsewhere in the app are still in-app-only until they are routed through that helper. Vercel/Firebase credentials and the updated rules must be configured before claiming background delivery is live.
