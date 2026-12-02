import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart'
    show defaultTargetPlatform, kIsWeb, TargetPlatform;

/// Firebase configuration for VYBE (`gen-lang-client-0618182643`).
///
/// Web credentials match the provisioned `firebase-applet-config.json`.
/// Before building native Android/iOS binaries, run:
///   dart pub global activate flutterfire_cli
///   flutterfire configure --project=gen-lang-client-0618182643
/// to populate native `androidAppId`, `iosAppId`, `google-services.json`,
/// and `GoogleService-Info.plist`.
class DefaultFirebaseOptions {
  static const String firestoreDatabaseId =
      'ai-studio-c782c40c-5e9d-478c-908e-5db1444dfd50';

  static FirebaseOptions get currentPlatform {
    if (kIsWeb) {
      return web;
    }
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        return android;
      case TargetPlatform.iOS:
        return ios;
      default:
        throw UnsupportedError(
          'DefaultFirebaseOptions are not supported for this platform.',
        );
    }
  }

  static const FirebaseOptions web = FirebaseOptions(
    apiKey: String.fromEnvironment('FIREBASE_API_KEY',
        defaultValue: 'YOUR_WEB_API_KEY_FROM_FLUTTERFIRE'),
    appId: '1:521242717083:web:fcfb824d2ff81f246f8f3e',
    messagingSenderId: '521242717083',
    projectId: 'gen-lang-client-0618182643',
    authDomain: 'gen-lang-client-0618182643.firebaseapp.com',
    storageBucket: 'gen-lang-client-0618182643.firebasestorage.app',
  );

  static const FirebaseOptions android = FirebaseOptions(
    apiKey: String.fromEnvironment('FIREBASE_ANDROID_API_KEY',
        defaultValue: 'REPLACE_VIA_FLUTTERFIRE_CONFIGURE'),
    appId: 'REPLACE_WITH_ANDROID_APP_ID',
    messagingSenderId: '521242717083',
    projectId: 'gen-lang-client-0618182643',
    storageBucket: 'gen-lang-client-0618182643.firebasestorage.app',
  );

  static const FirebaseOptions ios = FirebaseOptions(
    apiKey: String.fromEnvironment('FIREBASE_IOS_API_KEY',
        defaultValue: 'REPLACE_VIA_FLUTTERFIRE_CONFIGURE'),
    appId: 'REPLACE_WITH_IOS_APP_ID',
    messagingSenderId: '521242717083',
    projectId: 'gen-lang-client-0618182643',
    storageBucket: 'gen-lang-client-0618182643.firebasestorage.app',
    iosBundleId: 'com.vybe.social',
  );
}
