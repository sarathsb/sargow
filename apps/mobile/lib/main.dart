import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/config/app_router.dart';
import 'core/session/session_provider.dart';
import 'core/theme/app_theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProviderScope(child: VidhyamithruApp()));
}

class VidhyamithruApp extends ConsumerWidget {
  const VidhyamithruApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final status = ref.watch(sessionProvider.select((s) => s.status));
    final router = ref.watch(routerProvider);
    return MaterialApp.router(
      title: 'Vidhyamithru',
      debugShowCheckedModeBanner: false,
      theme: buildVidhyamithruTheme(),
      routerConfig: router,
      // Screens read the session while loading, so hold them until it is known.
      builder: (context, child) => status == AppSessionStatus.unknown
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : child!,
    );
  }
}
