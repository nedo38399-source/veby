# VYBE Mobile Setup & Stabilization Guide (`flutter_app`)

**Intended Native Mobile Build Path:** `/flutter_app` (Flutter) is the primary native Android & iOS codebase for **VYBE**. The repository root hosts the companion React/Vite Web + PWA client sharing the same Firebase backend (`gen-lang-client-0618182643`, Firestore database `ai-studio-c782c40c-5e9d-478c-908e-5db1444dfd50`).

---

## 1. Required Software Installations

Install these tools on your local development machine:

1. **Flutter SDK (`>= 3.24.0`, Dart SDK `>= 3.4.0`)**
   - Verify with: `flutter --version` and `flutter doctor -v`
2. **Firebase CLI & FlutterFire CLI**
   ```bash
   npm install -g firebase-tools
   dart pub global activate flutterfire_cli
   ```
   Ensure `$HOME/.pub-cache/bin` is on your `PATH`.
3. **Android Toolchain** (for Android builds)
   - Android Studio + Android SDK (API 35 target, minSdk 23) + Android SDK Command-line Tools
   - Java JDK 21+ (also required for running Firebase Local Emulator Suite)
   - Accept Android licenses: `flutter doctor --android-licenses`
4. **iOS Toolchain** (macOS only, for iOS builds)
   - Xcode 15+ and Xcode Command Line Tools (`xcode-select --install`)
   - CocoaPods (`sudo gem install cocoapods` or `brew install cocoapods`)

---

## 2. Firebase Native Configuration Instructions

Your Firebase project (`gen-lang-client-0618182643`) and Firestore database (`ai-studio-c782c40c-5e9d-478c-908e-5db1444dfd50`) are provisioned. However, native mobile credentials are **not** generated automatically by web provisioning and must be configured locally (placeholders remain in `flutter_app/lib/firebase_options.dart`):

1. **Authenticate Firebase CLI:**
   ```bash
   firebase login
   ```
2. **Generate Native Android & iOS Firebase Configs:**
   ```bash
   cd flutter_app
   flutterfire configure \
     --project=gen-lang-client-0618182643 \
     --platforms=android,ios,web \
     --android-package-name=com.vybe.social \
     --ios-bundle-id=com.vybe.social
   ```
   This will generate:
   - `flutter_app/android/app/google-services.json`
   - `flutter_app/ios/Runner/GoogleService-Info.plist`
   - Updated platform keys in `flutter_app/lib/firebase_options.dart`
3. **Preserve Custom Firestore Database ID:**
   After `flutterfire configure` regenerates `lib/firebase_options.dart`, confirm `DefaultFirebaseOptions` still exposes:
   ```dart
   static const String firestoreDatabaseId =
       'ai-studio-c782c40c-5e9d-478c-908e-5db1444dfd50';
   ```
   (`FirebaseVybeService` relies on `DefaultFirebaseOptions.firestoreDatabaseId` so queries target the provisioned database instead of `(default)`.)
4. **Enable Auth Sign-In Providers in Firebase Console:**
   Open **Firebase Console -> Authentication -> Sign-in method** for `gen-lang-client-0618182643` and enable:
   - **Email/Password**
   - **Google** (add your Android debug/release SHA-1 & SHA-256 fingerprints in Project Settings)
   - **Apple** (required for iOS Apple Sign-In; configure Apple Service ID / bundle `com.vybe.social`)

---

## 3. Android Setup Instructions

1. **Generate Platform Wrapper Files (if missing Gradle wrapper / `.iml`):**
   Because the container did not have `flutter` CLI installed, run this inside `flutter_app/` once to generate `android/gradlew`, `android/gradlew.bat`, and `android/local.properties` without overwriting your `lib/` code:
   ```bash
   cd flutter_app
   flutter create --platforms=android,ios --org=com.vybe --project-name=vybe .
   ```
   *(Review `git diff` after running to ensure `AndroidManifest.xml`, `build.gradle.kts`, and `Info.plist` keep `VYBE` branding and `com.vybe.social`.)*
2. **Add SHA-1 / SHA-256 for Google Sign-In:**
   ```bash
   cd flutter_app/android
   ./gradlew signingReport
   ```
   Copy the debug/release SHA-1 and SHA-256 hashes into **Firebase Console -> Project Settings -> Your Apps -> Android (`com.vybe.social`)**, then re-download `google-services.json`.
3. **Verify `google-services.json` Placement:**
   Confirm `flutter_app/android/app/google-services.json` exists before running Gradle; `android/app/build.gradle.kts` applies `id("com.google.gms.google-services")` and requires this file at compile time.

---

## 4. iOS Setup Instructions (macOS)

1. **Generate Xcode Runner Project (if not generated yet):**
   `flutter create --platforms=android,ios --org=com.vybe --project-name=vybe .` creates `ios/Runner.xcodeproj` and `ios/Runner.xcworkspace`.
2. **Install CocoaPods Dependencies:**
   ```bash
   cd flutter_app/ios
   pod install --repo-update
   ```
3. **Configure URL Schemes & Capabilities in Xcode (`ios/Runner.xcworkspace`):**
   - **Google Sign-In:** Copy `REVERSED_CLIENT_ID` from `GoogleService-Info.plist` into `ios/Runner/Info.plist` under `CFBundleURLTypes`.
   - **Apple Sign-In:** In Xcode -> **Runner -> Signing & Capabilities**, add **Sign in with Apple**.
   - Confirm Bundle Identifier is `com.vybe.social` and minimum deployment target is iOS 13.0+.

---

## 5. Exact Commands to Install Dependencies, Analyze, Test, and Run

Run all commands from `flutter_app/`:

```bash
cd flutter_app

# 1. Install Dart/Flutter packages
flutter pub get

# 2. Run static analyzer
flutter analyze

# 3. Run unit & widget tests (Light/Dark Mode + English LTR / Arabic RTL)
flutter test

# 4. Run on connected Android emulator/device or iOS simulator
flutter run

# 5. Build release artifacts
flutter build apk --release
flutter build appbundle --release
flutter build ios --release
```

To verify Firestore security rules locally against the Firebase Emulator (requires Java JDK 21+) from the repository root:

```bash
npx eslint firestore.rules
npm run test:emulator
```

---

## 6. Remaining Blockers

1. **Flutter & Dart SDKs Unavailable in Cloud Container:** `flutter pub get`, `flutter analyze`, `flutter test`, and native APK/IPA compilation could not be executed in this container and must be run locally.
2. **Missing Native Firebase Files (`google-services.json` & `GoogleService-Info.plist`):** Not generated yet; `flutter_app/lib/firebase_options.dart` intentionally retains placeholder `android`/`ios` IDs (`REPLACE_WITH_ANDROID_APP_ID`, `REPLACE_WITH_IOS_APP_ID`, `REPLACE_VIA_FLUTTERFIRE_CONFIGURE`) until you run `flutterfire configure --project=gen-lang-client-0618182643`.
3. **Missing Gradle Wrapper & Xcode `.xcodeproj`:** Generated automatically when you run `flutter create --platforms=android,ios .` locally inside `flutter_app/`.
4. **Auth Providers in Firebase Console:** Email/Password and Apple Sign-In must be manually enabled in Firebase Console before testing mobile sign-in flows.
5. **Rules Deployment Pending:** Updated `firestore.rules` and `firestore.indexes.json` are verified locally via the Firestore Emulator (`npm run test:emulator`) and must be deployed via `firebase deploy --only firestore:rules,firestore:indexes` before production use, followed by owner initialization of `/system/authority`.
