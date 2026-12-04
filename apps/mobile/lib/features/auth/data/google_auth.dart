import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_sign_in/google_sign_in.dart';

abstract class GoogleAuth {
  /// The signed-in Google ID token, or null if the person closed the picker.
  Future<String?> idToken();
}

class _PluginGoogleAuth implements GoogleAuth {
  Future<void>? _ready;

  @override
  Future<String?> idToken() async {
    // The web client ID comes from google-services.json (default_web_client_id).
    // The plugin allows initialize() only once.
    await (_ready ??= GoogleSignIn.instance.initialize());
    try {
      final account = await GoogleSignIn.instance.authenticate();
      final token = account.authentication.idToken;
      if (token == null) throw StateError('Google returned no ID token');
      return token;
    } on GoogleSignInException catch (e) {
      if (e.code == GoogleSignInExceptionCode.canceled) return null;
      rethrow;
    }
  }
}

/// Null where Google sign-in is not set up: only Android has the Firebase file.
final googleAuthProvider = Provider<GoogleAuth?>(
  (ref) => !kIsWeb && defaultTargetPlatform == TargetPlatform.android
      ? _PluginGoogleAuth()
      : null,
);
