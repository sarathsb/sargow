import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../network/api_client.dart';
import '../session/session_provider.dart';

class AnalyticsTracker {
  AnalyticsTracker(this._api, this._isDemo);
  final ApiClient _api;
  final bool _isDemo;

  Future<void> track(
    String eventName, {
    Map<String, dynamic>? properties,
  }) async {
    if (_isDemo) return;
    try {
      await _api.post(
        '/analytics/events/me',
        data: {
          'eventName': eventName,
          'properties': ?properties,
        },
      );
    } catch (_) {
      // Analytics must never break UX.
    }
  }
}

final analyticsProvider = Provider<AnalyticsTracker>((ref) {
  final session = ref.watch(sessionProvider);
  return AnalyticsTracker(ref.watch(apiClientProvider), session.isDemo);
});
