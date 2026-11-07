/// Push token resolution for device registration.
///
/// Production should wire `firebase_messaging` once a Firebase project is
/// configured (google-services.json / GoogleService-Info.plist). Until then:
/// - pass a real token via `--dart-define=FCM_TOKEN=...` for staging tests
/// - otherwise a stable install token is used (in-app inbox still works)
class PushToken {
  static const fromDefine = String.fromEnvironment('FCM_TOKEN');

  static Future<String?> resolveFcmToken() async {
    if (fromDefine.trim().isNotEmpty) return fromDefine.trim();
    // Integration point for firebase_messaging:
    // final messaging = FirebaseMessaging.instance;
    // return messaging.getToken();
    return null;
  }
}
