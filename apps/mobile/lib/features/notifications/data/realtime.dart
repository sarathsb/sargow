import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:web_socket_channel/web_socket_channel.dart';

import '../../../core/diagnostics/crash_reporter.dart';
import '../../../core/config/app_config.dart';
import '../../../core/session/session_provider.dart';
import 'notifications_repository.dart';

/// `https://host/api/v1` -> `wss://host/api/v1/realtime`.
Uri realtimeUri(String apiBaseUrl) {
  final base = Uri.parse(apiBaseUrl);
  return base.replace(
    scheme: base.scheme == 'https' ? 'wss' : 'ws',
    path: '${base.path.replaceAll(RegExp(r'/$'), '')}/realtime',
  );
}

/// Goes up by one each time the server says a new notification exists.
/// Connected only while signed in; the socket carries no content.
final notificationTickProvider = StateNotifierProvider<NotificationSocket, int>((ref) {
  final session = ref.watch(sessionProvider);
  final token = session.status == AppSessionStatus.authenticated ? session.accessToken : null;
  return NotificationSocket(
    token: token,
    // Any signed-in call renews an expired token, which rebuilds this provider.
    beforeRetry: () => ref.read(notificationsRepositoryProvider).unreadCount(),
  );
});

class NotificationSocket extends StateNotifier<int> {
  NotificationSocket({required this.token, required this.beforeRetry}) : super(0) {
    if (token != null) unawaited(_connect());
  }

  final String? token;
  final Future<void> Function() beforeRetry;

  WebSocketChannel? _channel;
  Timer? _retry;
  int _failures = 0;

  Future<void> _connect() async {
    try {
      final channel = WebSocketChannel.connect(realtimeUri(AppConfig.apiBaseUrl));
      _channel = channel;
      await channel.ready;
      if (!mounted) return;
      channel.stream.listen(_onMessage, onDone: _scheduleRetry, onError: (_) {});
      channel.sink.add(jsonEncode({'token': token}));
    } catch (_) {
      // No socket is not an error for the learner: the bell still loads on open.
      _scheduleRetry();
    }
  }

  void _onMessage(dynamic raw) {
    if (!mounted) return;
    final type = (jsonDecode(raw.toString()) as Map)['type'];
    if (type == 'ready') _failures = 0;
    if (type == 'notification') state = state + 1;
  }

  void _scheduleRetry() {
    if (!mounted) return;
    _retry?.cancel();
    // 5 s, 10 s, 20 s ... at most 5 minutes.
    final seconds = min(300, 5 * (1 << min(_failures++, 6)));
    _retry = Timer(Duration(seconds: seconds), () async {
      try {
        await beforeRetry();
      } catch (e, st) {
        reportError(e, st, reason: 'refresh before reconnect');
      }
      if (mounted) await _connect();
    });
  }

  @override
  void dispose() {
    _retry?.cancel();
    unawaited(_channel?.sink.close());
    super.dispose();
  }
}
