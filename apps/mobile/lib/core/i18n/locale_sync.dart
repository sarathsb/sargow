import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/diagnostics/crash_reporter.dart';
import '../network/api_client.dart';
import 'app_strings.dart';

/// Applies the language saved on the account, so a sign-in on any device shows
/// it without a visit to Settings. A failed request keeps the local choice.
final syncLocaleProvider = Provider<Future<void> Function()>((ref) {
  return () async {
    try {
      final res = await ref.read(apiClientProvider).get('/users/me/preferences');
      final preferred = (res['data'] as Map?)?['preferMalayalam'];
      if (preferred is bool) {
        await ref.read(localeControllerProvider.notifier).setMalayalam(preferred);
      }
    } catch (e, st) {
      reportError(e, st, reason: 'sync language preference');
    }
  };
});
