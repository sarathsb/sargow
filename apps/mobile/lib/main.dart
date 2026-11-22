import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/config/app_router.dart';
import 'core/push/push_router.dart';
import 'core/session/session_provider.dart';
import 'core/theme/app_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // A missing google-services.json must not crash dev builds.
  await initFirebase();
  runApp(const ProviderScope(child: SargowApp()));
}

class SargowApp extends ConsumerStatefulWidget {
  const SargowApp({super.key});

  @override
  ConsumerState<SargowApp> createState() => _SargowAppState();
}

class _SargowAppState extends ConsumerState<SargowApp> {
  bool _pushStarted = false;

  /// After login: ask for notification permission and route push taps.
  void _startPush() {
    if (_pushStarted) return;
    _pushStarted = true;
    requestPushPermission();
    // Read the router at tap time: the provider rebuilds it on session changes.
    listenForPushTaps((route) => ref.read(routerProvider).go(route));
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(sessionProvider.select((s) => s.status), (_, next) {
      if (next == AppSessionStatus.authenticated) _startPush();
    });
    final status = ref.watch(sessionProvider.select((s) => s.status));
    final router = ref.watch(routerProvider);
    return MaterialApp.router(
      title: 'Sargow',
      debugShowCheckedModeBanner: false,
      theme: buildSargowTheme(),
      routerConfig: router,
      // Screens read the session while loading, so hold them until it is known.
      builder: (context, child) => status == AppSessionStatus.unknown
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : child!,
    );
  }
}
