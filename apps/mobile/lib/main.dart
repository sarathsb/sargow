import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/config/app_router.dart';
import 'core/diagnostics/crash_reporter.dart';
import 'core/diagnostics/crashlytics_sink.dart';
import 'core/push/push_router.dart';
import 'core/session/app_restart.dart';
import 'core/session/session_provider.dart';
import 'features/auth/application/sign_out.dart';
import 'features/care/eye_care.dart';
import 'features/maintenance/maintenance.dart';
import 'features/notifications/data/notifications_repository.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/theme_mode.dart';
import 'core/navigation/back_dispatcher.dart';
import 'core/i18n/app_strings.dart';
import 'core/i18n/locale_sync.dart';
import 'features/family/application/roles_provider.dart';
import 'core/ui/motion.dart';
import 'core/ui/splash.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // A missing google-services.json must not crash dev builds.
  final firebaseReady = await initFirebase();
  installCrashHandlers(firebaseReady ? await crashlyticsSink() : null);
  if (kReleaseMode) ErrorWidget.builder = brokenWidget;
  runApp(const AppRestart(child: ProviderScope(child: SargowApp())));
}

class SargowApp extends ConsumerStatefulWidget {
  const SargowApp({super.key});

  @override
  ConsumerState<SargowApp> createState() => _SargowAppState();
}

class _SargowAppState extends ConsumerState<SargowApp>
    with WidgetsBindingObserver {
  bool _pushStarted = false;
  bool _introDone = false;

  late final _back = VmBackDispatcher(
    router: () => ref.read(routerProvider),
    dashboard: () => switch (ref.read(effectiveRoleProvider)) {
      AppRole.parent => '/parent',
      AppRole.teacher => '/teach-today',
      _ => '/home',
    },
    exitHint: () => ref
        .read(appStringsProvider)
        .t('Press back again to exit', 'പുറത്തുകടക്കാൻ വീണ്ടും അമർത്തുക'),
  );

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    _back.dispose();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangePlatformBrightness() => setState(() {});

  /// Colour tokens are read during build, so a mode change has to rebuild every
  /// element, including const subtrees. State and navigation are kept.
  void _applyBrightness(ThemeMode mode) {
    final dark = switch (mode) {
      ThemeMode.dark => true,
      ThemeMode.light => false,
      ThemeMode.system =>
        WidgetsBinding.instance.platformDispatcher.platformBrightness ==
            Brightness.dark,
    };
    if (dark == VmColors.isDark) return;
    VmColors.isDark = dark;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      void rebuild(Element e) {
        e.markNeedsBuild();
        e.visitChildren(rebuild);
      }

      if (mounted) (context as Element).visitChildren(rebuild);
    });
  }

  /// After login: ask for notification permission and route push taps.
  /// Registers this phone's push token for the signed-in account (every
  /// sign-in, so parent-only users and a second account on the same phone get
  /// their own pushes), and again whenever Firebase rotates the token.
  void _registerDevice() {
    Future<void> register() async {
      if (ref.read(sessionProvider).status != AppSessionStatus.authenticated) {
        return;
      }
      try {
        await ref
            .read(notificationsRepositoryProvider)
            .ensureDeviceRegistered();
      } catch (_) {
        // Push is best effort; the in-app inbox still works.
      }
    }

    register();
    listenForTokenRefresh(register);
  }

  void _startPush() {
    if (_pushStarted) return;
    _pushStarted = true;
    requestPushPermission();
    // Read the router at tap time: the provider rebuilds it on session changes.
    listenForPushTaps((route) => ref.read(routerProvider).go(route));
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(sessionProvider.select((s) => s.status), (previous, next) {
      if (previous == AppSessionStatus.authenticated &&
          next == AppSessionStatus.unauthenticated) {
        ref.read(forgetLearnerDataProvider)();
      }
      if (next == AppSessionStatus.authenticated) {
        if (!ref.read(sessionProvider).isDemo) ref.read(syncLocaleProvider)();
        _startPush();
        _registerDevice();
      }
    });
    final status = ref.watch(sessionProvider.select((s) => s.status));
    final router = ref.watch(routerProvider);
    _applyBrightness(ref.watch(themeModeProvider));
    return MaterialApp.router(
      title: 'Sargow',
      debugShowCheckedModeBanner: false,
      theme: buildSargowTheme(),
      routerDelegate: router.routerDelegate,
      routeInformationParser: router.routeInformationParser,
      routeInformationProvider: router.routeInformationProvider,
      backButtonDispatcher: _back,
      // Screens read the session while loading, so hold them until it is known
      // (and until the opening animation has played).
      builder: (context, child) => AnimatedSwitcher(
        duration: VmMotion.base,
        child: !_introDone || status == AppSessionStatus.unknown
            ? VmSplash(
                key: const ValueKey('splash'),
                tagline: ref.watch(appStringsProvider).tagline,
                busy: _introDone,
                onDone: () => setState(() => _introDone = true),
              )
            : MaintenanceGate(child: EyeCareShell(child: child!)),
      ),
    );
  }
}
