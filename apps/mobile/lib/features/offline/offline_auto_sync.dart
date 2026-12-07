import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/session/session_provider.dart';
import '../../core/ui/toast.dart';
import 'offline_sync.dart';

/// Sends finished offline quizzes when the app opens and each time it comes
/// back to the front. Quiet unless something was marked.
class OfflineAutoSync extends ConsumerStatefulWidget {
  const OfflineAutoSync({super.key, required this.child});

  final Widget child;

  @override
  ConsumerState<OfflineAutoSync> createState() => _OfflineAutoSyncState();
}

class _OfflineAutoSyncState extends ConsumerState<OfflineAutoSync>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    Future.microtask(_sync);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _sync();
  }

  Future<void> _sync() async {
    final session = ref.read(sessionProvider);
    if (session.isDemo || session.status != AppSessionStatus.authenticated) {
      return;
    }
    try {
      final report = await ref.read(offlineSyncProvider).syncAll();
      final n = report.synced.length;
      if (n == 0 || !mounted) return;
      final s = ref.read(appStringsProvider);
      VmToast.show(
        context,
        s.t(
          n == 1
              ? 'Your offline quiz is marked. See Downloads.'
              : '$n offline quizzes are marked. See Downloads.',
          '$n ഓഫ്‌ലൈൻ ക്വിസുകൾക്ക് മാർക്കായി. ഡൗൺലോഡുകൾ കാണുക.',
        ),
        type: VmToastType.success,
      );
    } catch (_) {
      // Sync is best effort; the queue stays for next time.
    }
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
