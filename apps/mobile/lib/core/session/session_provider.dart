import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../config/app_config.dart';
import '../network/api_client.dart';

const kAccessTokenKey = 'access_token';
const kRefreshTokenKey = 'refresh_token';
const kPresentationModeKey = 'presentation_mode';
const kOnboardingDoneKey = 'onboarding_done_local';

enum AppSessionStatus { unknown, unauthenticated, authenticated, demo }

class AppSession {
  const AppSession({
    required this.status,
    this.accessToken,
    this.refreshToken,
  });

  final AppSessionStatus status;
  final String? accessToken;
  final String? refreshToken;

  bool get isDemo => status == AppSessionStatus.demo;
  bool get isAuthenticated =>
      status == AppSessionStatus.authenticated || isDemo;
}

class SessionNotifier extends StateNotifier<AppSession> {
  SessionNotifier(this._storage)
      : super(const AppSession(status: AppSessionStatus.unknown)) {
    _hydrate();
  }

  final FlutterSecureStorage _storage;

  /// A broken keystore must not leave the app waiting forever: treat any
  /// read error as signed out.
  Future<void> _hydrate() async {
    try {
      await _restore();
    } catch (e, st) {
      debugPrint('Session restore failed: $e\n$st');
      state = const AppSession(status: AppSessionStatus.unauthenticated);
    }
  }

  Future<void> _restore() async {
    final access = await _storage.read(key: kAccessTokenKey);
    final refresh = await _storage.read(key: kRefreshTokenKey);
    final demo = await _storage.read(key: kPresentationModeKey);
    if (demo == '1' && !AppConfig.allowDemoMode) {
      await signOut();
      return;
    }
    if (demo == '1' && access != null) {
      state = AppSession(
        status: AppSessionStatus.demo,
        accessToken: access,
        refreshToken: refresh,
      );
      return;
    }
    if (access != null && access.isNotEmpty && demo != '1') {
      state = AppSession(
        status: AppSessionStatus.authenticated,
        accessToken: access,
        refreshToken: refresh,
      );
      return;
    }
    state = const AppSession(status: AppSessionStatus.unauthenticated);
  }

  Future<void> setAuthenticated({
    required String accessToken,
    required String refreshToken,
  }) async {
    await _storage.write(key: kAccessTokenKey, value: accessToken);
    await _storage.write(key: kRefreshTokenKey, value: refreshToken);
    await _storage.delete(key: kPresentationModeKey);
    state = AppSession(
      status: AppSessionStatus.authenticated,
      accessToken: accessToken,
      refreshToken: refreshToken,
    );
  }

  Future<void> enterDemoMode() async {
    if (!AppConfig.allowDemoMode) return;
    await _storage.write(key: kAccessTokenKey, value: 'demo-access');
    await _storage.write(key: kRefreshTokenKey, value: 'demo-refresh');
    await _storage.write(key: kPresentationModeKey, value: '1');
    state = const AppSession(
      status: AppSessionStatus.demo,
      accessToken: 'demo-access',
      refreshToken: 'demo-refresh',
    );
  }

  Future<void> updateAccessToken(String accessToken) async {
    await _storage.write(key: kAccessTokenKey, value: accessToken);
    state = AppSession(
      status: state.status,
      accessToken: accessToken,
      refreshToken: state.refreshToken,
    );
  }

  Future<void> signOut() async {
    await _storage.delete(key: kAccessTokenKey);
    await _storage.delete(key: kRefreshTokenKey);
    await _storage.delete(key: kPresentationModeKey);
    state = const AppSession(status: AppSessionStatus.unauthenticated);
  }

  Future<bool> isOnboardingDoneLocally() async {
    return (await _storage.read(key: kOnboardingDoneKey)) == '1';
  }

  Future<void> clearOnboardingDoneLocally() async {
    await _storage.delete(key: kOnboardingDoneKey);
  }

  Future<void> markOnboardingDoneLocally() async {
    await _storage.write(key: kOnboardingDoneKey, value: '1');
  }
}

final sessionProvider =
    StateNotifierProvider<SessionNotifier, AppSession>((ref) {
  return SessionNotifier(ref.watch(secureStorageProvider));
});
