import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/i18n/app_strings.dart';

/// Whether online classes have launched in this build.
final liveClassesEnabledProvider = Provider<bool>(
  (ref) => AppConfig.liveClasses,
);

/// Shown instead of live class screens until they launch.
class LiveComingSoon extends ConsumerWidget {
  const LiveComingSoon({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Online classes', 'ഓൺലൈൻ ക്ലാസുകൾ'))),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                Icons.videocam_outlined,
                size: 48,
                color: theme.colorScheme.primary,
              ),
              const SizedBox(height: 16),
              Text(
                s.t(
                  'Online classes are coming soon.',
                  'ഓൺലൈൻ ക്ലാസുകൾ ഉടൻ വരുന്നു.',
                ),
                textAlign: TextAlign.center,
                style: theme.textTheme.titleMedium,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// [child] once online classes are on, [LiveComingSoon] before that.
class LiveGate extends ConsumerWidget {
  const LiveGate({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) =>
      ref.watch(liveClassesEnabledProvider) ? child : const LiveComingSoon();
}
