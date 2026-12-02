# VYBE — Android & iOS Mobile Build Path Clarification

## Intended Native Mobile Build Path: Flutter (`/flutter_app`)
The intended and primary native mobile codebase for **VYBE** (Android & iOS) is the **Flutter application inside `/flutter_app`**.
- Refer to **`MOBILE_SETUP_GUIDE.md`** for Flutter SDK setup, `flutterfire configure`, `google-services.json`, `GoogleService-Info.plist`, and native Android/iOS build commands (`flutter build appbundle --release`, `flutter build ipa --release`).
- Native mobile credentials in `flutter_app/lib/firebase_options.dart` intentionally remain placeholders (`REPLACE_WITH_ANDROID_APP_ID`, `REPLACE_WITH_IOS_APP_ID`, `REPLACE_VIA_FLUTTERFIRE_CONFIGURE`) until you run `flutterfire configure` against Firebase project `gen-lang-client-0618182643`.

---

## Web PWA & Optional Capacitor Alternative
The root Vite/React application serves **Web + installable PWA** (`manifest` + service worker + `apple-touch-icon.png`) out of the box. Capacitor packages are **not** installed in `package.json`.

Only if you deliberately prefer a WebView wrapper around `dist/` instead of `/flutter_app`:
1. `npm run build`
2. `npm install @capacitor/core @capacitor/cli && npx cap init VYBE com.vybe.social --web-dir dist`
3. Add `@capacitor/android` / `@capacitor/ios`, place `google-services.json` / `GoogleService-Info.plist`, and run `npx cap sync`.
