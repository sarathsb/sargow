import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n/app_strings.dart';
import 'garden_api.dart';
import '../../core/ui/loading.dart';

/// Memory Garden: each chapter you practised is a plant. Practise it again to water it.
class GardenScreen extends ConsumerWidget {
  const GardenScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final garden = ref.watch(gardenProvider);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Memory Garden', 'ഓർമ്മത്തോട്ടം'))),
      body: garden.when(
        loading: () => const VmLoading(shape: VmLoadingShape.grid),
        error: (_, _) => Center(
          child: TextButton(
            onPressed: () => ref.invalidate(gardenProvider),
            child: Text(s.t('Could not load. Try again', 'ലോഡ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കൂ')),
          ),
        ),
        data: (g) {
          if (g.plants.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(32),
                child: Text(
                  s.t(
                    'Practise a chapter to plant your first seed 🌱',
                    'ആദ്യത്തെ വിത്ത് നടാൻ ഒരു അധ്യായം പരിശീലിക്കൂ 🌱',
                  ),
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }
          return ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Text(
                g.needWater == 0
                    ? s.t('All plants are happy today.', 'എല്ലാ ചെടികളും ഇന്ന് സന്തോഷത്തിലാണ്.')
                    : s.t('${g.needWater} plants need water.', '${g.needWater} ചെടികൾക്ക് വെള്ളം വേണം.'),
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 4),
              Text(
                s.t('Tap a plant and do a quick quiz to water it.', 'ചെടിയിൽ തൊട്ട് ഒരു ക്വിസ് ചെയ്താൽ വെള്ളമായി.'),
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 12),
              for (final p in g.plants)
                Card(
                  child: ListTile(
                    key: Key('plant-${p.topicId}'),
                    leading: Text(p.emoji, style: const TextStyle(fontSize: 28)),
                    title: Text(s.ml ? p.nameMl : p.nameEn),
                    subtitle: Text(_status(s, p)),
                    trailing: const Icon(CupertinoIcons.chevron_forward),
                    onTap: () => context.push('/chapter/${p.examSlug}/${p.topicId}'),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }

  String _status(AppStrings s, Plant p) => switch (p.state) {
    PlantState.healthy => s.t('Fresh for ${p.dueIn} more days', '${p.dueIn} ദിവസം കൂടി പുതുമ'),
    PlantState.thirsty => s.t('Thirsty: water it today', 'ദാഹിക്കുന്നു: ഇന്ന് വെള്ളമൊഴിക്കൂ'),
    PlantState.wilting => s.t('Wilting: needs water now', 'വാടുന്നു: ഉടൻ വെള്ളം വേണം'),
  };
}
