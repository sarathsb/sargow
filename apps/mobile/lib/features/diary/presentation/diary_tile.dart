import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/ui/vm_widgets.dart';

/// Home tile that opens the private diary.
class DiaryTile extends ConsumerWidget {
  const DiaryTile({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(sessionProvider).isDemo) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    return InkWell(
      key: const Key('diary-tile'),
      borderRadius: BorderRadius.circular(18),
      onTap: () => context.push('/diary'),
      child: VmCard(
        child: Row(
          children: [
            const Text('📔', style: TextStyle(fontSize: 28)),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                s.t('My diary: private, just for me', 'എന്റെ ഡയറി: സ്വകാര്യം, എനിക്ക് മാത്രം'),
                style: Theme.of(context).textTheme.titleSmall,
              ),
            ),
            const Icon(Icons.chevron_right),
          ],
        ),
      ),
    );
  }
}
