# VYBE Flutter Mobile App (Android & iOS)

This directory contains the native **Flutter** Android/iOS project for **VYBE** alongside the live Vite PWA web app at the repository root.

## Prerequisites
- Flutter SDK (`>= 3.24`) & Dart SDK (`>= 3.4`)
- Xcode (macOS) for iOS builds, Android Studio / Android SDK for Android builds
- `flutterfire_cli` (`dart pub global activate flutterfire_cli`)

## Setup & Native Firebase Registration
1. Register Android (`com.vybe.social`) and iOS (`com.vybe.social`) apps against Firebase project `gen-lang-client-0618182643`:
   ```bash
   cd flutter_app
   flutterfire configure --project=gen-lang-client-0618182643
   ```
   This generates `android/app/google-services.json`, `ios/Runner/GoogleService-Info.plist`, and populates native keys in `lib/firebase_options.dart`.
2. Ensure the Firestore database ID remains `ai-studio-c782c40c-5e9d-478c-908e-5db1444dfd50` (already wired in `lib/services/firebase_vybe_service.dart`).
3. Install Dart dependencies & run tests:
   ```bash
   flutter pub get
   flutter test
   ```
4. Build Android & iOS releases:
   ```bash
   flutter build appbundle --release
   flutter build ipa --release
   ```
