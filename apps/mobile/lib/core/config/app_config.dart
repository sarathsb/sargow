import 'package:flutter/foundation.dart';

/// API base URL configuration.
///
/// **Debug / local:** defaults to the Android emulator loopback host unless
/// overridden with `--dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1`.
///
/// **Release / production:** must pass an HTTPS URL, e.g.
/// `--dart-define=API_BASE_URL=https://api.example.com/api/v1`.
/// Cleartext HTTP is rejected in release builds.
bool demoModeAllowed({required bool releaseBuild, required bool allowDefine}) =>
    !releaseBuild || allowDefine;

class AppConfig {
  static const _definedBase = String.fromEnvironment('API_BASE_URL');

  /// Force Malayalam UI when `FORCE_LOCALE=ml` (or English with `en`).
  static const forceLocale = String.fromEnvironment('FORCE_LOCALE');

  /// Optional app link / deep-link scheme for production builds.
  static const deepLinkScheme = String.fromEnvironment(
    'DEEP_LINK_SCHEME',
    defaultValue: 'sargow',
  );

  /// Local emulator default (debug only). Not used in release builds.
  static const debugEmulatorDefault =
      'http://10.0.2.2:3000/api/v1';

  /// Demo mode shows sample data, so release builds leave it out unless a
  /// build is made for presentations with `--dart-define=ALLOW_DEMO=true`.
  static bool get allowDemoMode => demoModeAllowed(
        releaseBuild: kReleaseMode,
        allowDefine: const bool.fromEnvironment('ALLOW_DEMO'),
      );

  /// Online classes show "Coming soon" unless the build turns them on with
  /// `--dart-define=LIVE_CLASSES=true`.
  static const liveClasses = bool.fromEnvironment('LIVE_CLASSES');

  static String get apiBaseUrl {
    if (_definedBase.isNotEmpty) {
      final uri = Uri.tryParse(_definedBase);
      if (uri == null || !uri.hasScheme || uri.host.isEmpty) {
        throw StateError('Invalid API_BASE_URL: "$_definedBase"');
      }
      if (kReleaseMode && uri.scheme != 'https') {
        throw StateError(
          'Release builds require HTTPS API_BASE_URL '
          '(pass --dart-define=API_BASE_URL=https://...).',
        );
      }
      return _definedBase;
    }

    if (kReleaseMode) {
      throw StateError(
        'Release builds must set API_BASE_URL via --dart-define '
        '(HTTPS, e.g. https://api.example.com/api/v1).',
      );
    }

    return debugEmulatorDefault;
  }
}
