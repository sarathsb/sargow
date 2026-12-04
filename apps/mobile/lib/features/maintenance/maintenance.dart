import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/config/app_config.dart';
import '../../core/i18n/app_strings.dart';

/// The message to show while the API is closed for maintenance, else null.
final maintenanceProvider = StateProvider<String?>((ref) => null);

/// The message of a 503 `MAINTENANCE` reply, else null.
String? maintenanceMessage(DioException error) {
  final body = error.response?.data;
  if (error.response?.statusCode != 503 || body is! Map) return null;
  final details = body['error'];
  if (details is! Map || details['code'] != 'MAINTENANCE') return null;
  return details['message']?.toString() ?? '';
}

class Maintenance {
  const Maintenance({required this.enabled, required this.en, this.ml});
  final bool enabled;
  final String en;
  final String? ml;
}

/// Asks the public endpoint, which stays open during maintenance.
final maintenanceCheckProvider = Provider<Future<Maintenance> Function()>((ref) {
  return () async {
    final res = await Dio(
      BaseOptions(
        baseUrl: AppConfig.apiBaseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 20),
      ),
    ).get<dynamic>('/public/maintenance');
    final data = (res.data as Map)['data'] as Map;
    final message = data['message'] as Map;
    return Maintenance(
      enabled: data['enabled'] == true,
      en: '${message['en'] ?? ''}',
      ml: message['ml']?.toString(),
    );
  };
});

/// Covers the app during maintenance. The app stays mounted underneath, so the
/// learner returns to the same screen.
class MaintenanceGate extends ConsumerStatefulWidget {
  const MaintenanceGate({super.key, required this.child});
  final Widget child;

  @override
  ConsumerState<MaintenanceGate> createState() => _MaintenanceGateState();
}

class _MaintenanceGateState extends ConsumerState<MaintenanceGate> {
  bool _checking = false;

  Future<void> _retry() async {
    setState(() => _checking = true);
    final strings = ref.read(appStringsProvider);
    try {
      final state = await ref.read(maintenanceCheckProvider)();
      final ml = state.ml ?? '';
      ref.read(maintenanceProvider.notifier).state =
          state.enabled ? (strings.ml && ml.isNotEmpty ? ml : state.en) : null;
    } catch (_) {
      // Still unreachable: keep the screen.
    } finally {
      if (mounted) setState(() => _checking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final message = ref.watch(maintenanceProvider);
    final strings = ref.watch(appStringsProvider);
    return Stack(
      children: [
        widget.child,
        if (message != null)
          Positioned.fill(
            child: Scaffold(
              body: SafeArea(
                child: Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(CupertinoIcons.wrench, size: 56),
                        const SizedBox(height: 16),
                        Text(
                          strings.t('We will be right back', 'ഉടൻ തിരിച്ചെത്താം'),
                          style: Theme.of(context).textTheme.titleLarge,
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 8),
                        Text(message, textAlign: TextAlign.center),
                        const SizedBox(height: 24),
                        FilledButton(
                          onPressed: _checking ? null : _retry,
                          child: Text(strings.t('Try again', 'വീണ്ടും ശ്രമിക്കുക')),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
