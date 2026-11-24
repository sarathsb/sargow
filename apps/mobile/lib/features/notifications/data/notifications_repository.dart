import 'package:flutter/foundation.dart';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../../../core/network/api_client.dart';
import '../../../core/push/push_token.dart';

const _kDeviceTokenKey = 'vm_device_token';

class NotificationsRepository {
  NotificationsRepository(this._api, this._storage);
  final ApiClient _api;
  final FlutterSecureStorage _storage;

  Future<List<Map<String, dynamic>>> listInbox({bool unreadOnly = false}) async {
    final rows = await _api.getList(
      '/users/me/notifications',
      query: unreadOnly ? {'filter': 'unread'} : null,
    );
    return rows
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
  }

  Future<int> unreadCount() async {
    final res = await _api.get('/users/me/notifications/unread-count');
    final data = res['data'];
    if (data is Map && data['unreadCount'] is num) {
      return (data['unreadCount'] as num).toInt();
    }
    return 0;
  }

  Future<void> markRead(String id) async {
    await _api.patch('/users/me/notifications/$id/read');
  }

  /// Tells the server the learner tapped a campaign (for delivery stats).
  Future<void> campaignEvent(String campaignId, String type) async {
    await _api.post('/campaigns/$campaignId/events', data: {'type': type});
  }

  Future<void> markAllRead() async {
    await _api.post('/users/me/notifications/read-all');
  }

  /// Registers a device token for push routing.
  /// Prefers a real FCM token when available; otherwise a stable install token.
  Future<void> ensureDeviceRegistered() async {
    final fcm = await PushToken.resolveFcmToken();
    var token = fcm;
    if (token == null || token.length < 8) {
      token = await _storage.read(key: _kDeviceTokenKey);
      if (token == null || token.length < 8) {
        token =
            'vm-${DateTime.now().millisecondsSinceEpoch}-${defaultTargetPlatform.name}';
        await _storage.write(key: _kDeviceTokenKey, value: token);
      }
    } else {
      await _storage.write(key: _kDeviceTokenKey, value: token);
    }
    try {
      await _api.post(
        '/users/me/device-tokens',
        data: {'token': token, 'platform': _platform},
      );
    } on DioException {
      // Non-fatal — in-app inbox still works without push registration.
    }
  }

  /// Detaches this device's token from the signed-in account (call before
  /// the session is cleared). The token goes in the body, not the URL, so it
  /// never lands in access logs. Errors reach the caller.
  Future<void> unregisterDevice() async {
    final token = await _storage.read(key: _kDeviceTokenKey);
    if (token == null || token.length < 8) return;
    await _api.delete(
      '/users/me/device-tokens',
      data: {'token': token, 'platform': _platform},
    );
  }

  String get _platform => kIsWeb
      ? 'web'
      : defaultTargetPlatform == TargetPlatform.iOS
          ? 'ios'
          : 'android';
}

final notificationsRepositoryProvider = Provider<NotificationsRepository>((ref) {
  return NotificationsRepository(
    ref.watch(apiClientProvider),
    ref.watch(secureStorageProvider),
  );
});
