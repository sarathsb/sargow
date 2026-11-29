import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../i18n/app_strings.dart';
import '../ui/motion.dart';
import '../ui/vm_widgets.dart';

/// Light, dark, or follow the phone. Saved on this device.
final themeModeProvider = StateNotifierProvider<ThemeModeNotifier, ThemeMode>(
  (ref) => ThemeModeNotifier(),
);

class ThemeModeNotifier extends StateNotifier<ThemeMode> {
  ThemeModeNotifier() : super(ThemeMode.system) {
    _load();
  }

  static const _key = 'theme_mode';
  bool _chosen = false;

  Future<void> _load() async {
    try {
      final saved = (await SharedPreferences.getInstance()).getString(_key);
      if (!mounted || _chosen || saved == null) return;
      state = ThemeMode.values.asNameMap()[saved] ?? ThemeMode.system;
    } catch (_) {
      // No storage: keep following the phone.
    }
  }

  Future<void> set(ThemeMode mode) async {
    _chosen = true;
    state = mode;
    try {
      await (await SharedPreferences.getInstance()).setString(_key, mode.name);
    } catch (_) {
      // The choice still applies for this run.
    }
  }
}

/// Settings block: System / Light / Dark.
class AppearanceSettings extends ConsumerWidget {
  const AppearanceSettings({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final mode = ref.watch(themeModeProvider);
    return VmCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            s.t('Appearance', 'രൂപം'),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 12),
          VmPillTabs(
            labels: [
              s.t('System', 'ഫോൺ പോലെ'),
              s.t('Light', 'ലൈറ്റ്'),
              s.t('Dark', 'ഡാർക്ക്'),
            ],
            selected: mode.index,
            onSelected: (i) {
              vmHaptic(VmHaptic.selection);
              ref.read(themeModeProvider.notifier).set(ThemeMode.values[i]);
            },
          ),
        ],
      ),
    );
  }
}
