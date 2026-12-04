import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/session/session_provider.dart';
import '../../core/ui/vm_widgets.dart';
import 'garden_api.dart';

/// Home row: Memory Garden, My Study Room and the private diary.
class HabitTiles extends ConsumerWidget {
  const HabitTiles({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(sessionProvider).isDemo) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    final water = ref
        .watch(gardenProvider)
        .maybeWhen(data: (g) => g.needWater, orElse: () => 0);
    // Equal heights even when one name wraps at a large text size.
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: _Tile(
              key: const Key('garden-tile'),
              emoji: water > 0 ? '🌿' : '🌱',
              label: s.t('Garden', 'തോട്ടം'),
              note: water > 0
                  ? s.t('$water need water', '$water ന് വെള്ളം')
                  : null,
              route: '/garden',
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: _Tile(
              key: const Key('room-tile'),
              emoji: '🛏️',
              label: s.t('My room', 'എന്റെ മുറി'),
              route: '/room',
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: _Tile(
              key: const Key('diary-tile'),
              emoji: '📔',
              label: s.t('Diary', 'ഡയറി'),
              route: '/diary',
            ),
          ),
        ],
      ),
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile({
    super.key,
    required this.emoji,
    required this.label,
    required this.route,
    this.note,
  });
  final String emoji;
  final String label;
  final String route;
  final String? note;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: () => context.push(route),
      child: VmCard(
        child: Column(
          children: [
            Text(emoji, style: const TextStyle(fontSize: 28)),
            const SizedBox(height: 6),
            Text(
              label,
              style: Theme.of(context).textTheme.titleSmall,
              textAlign: TextAlign.center,
            ),
            if (note != null)
              Text(
                note!,
                style: Theme.of(context).textTheme.bodySmall,
                textAlign: TextAlign.center,
              ),
          ],
        ),
      ),
    );
  }
}
