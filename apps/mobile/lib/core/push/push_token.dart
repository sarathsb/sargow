import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

/// Push token resolution for device registration.
///
/// Uses the real FCM token when Firebase is initialised (needs
/// android/app/google-services.json). Otherwise:
/// - a token passed via `--dart-define=FCM_TOKEN=...` for staging tests
/// - or null, and the caller falls back to a stable install token
///   (in-app inbox still works)
class PushToken {
  static const fromDefine = String.fromEnvironment('FCM_TOKEN');

  static Future<String?> resolveFcmToken() async {
    if (Firebase.apps.isNotEmpty) {
      try {
        // getToken (FCM registration token) is what the API's HTTP v1 sender
        // needs; v17's register()/onRegistered yields a FID instead.
        // ignore: deprecated_member_use
        final token = await FirebaseMessaging.instance.getToken();
        if (token != null && token.isNotEmpty) return token;
      } catch (_) {
        // Fall through to the define / null.
      }
    }
    if (fromDefine.trim().isNotEmpty) return fromDefine.trim();
    return null;
  }
}
