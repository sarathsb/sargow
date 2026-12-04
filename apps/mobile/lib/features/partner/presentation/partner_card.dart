import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/partner_api.dart';
import 'promise_text.dart';

/// Home card: the learner's study partner with its name, growth stage, streak
/// and streak shields. Before a partner is picked it invites them to pick one.
class PartnerCard extends ConsumerWidget {
  const PartnerCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(sessionProvider).isDemo) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    final data = ref.watch(partnerProvider);
    return data.when(
      loading: () => const SizedBox(height: 0),
      error: (_, _) => VmCard(
        child: Row(
          children: [
            Expanded(
              child: Text(
                s.t('Could not load your study partner.', 'സ്റ്റഡി പാർട്ണറെ ലോഡ് ചെയ്യാനായില്ല.'),
              ),
            ),
            TextButton(
              key: const Key('partner-retry'),
              onPressed: () => ref.invalidate(partnerProvider),
              child: Text(s.t('Retry', 'വീണ്ടും ശ്രമിക്കുക')),
            ),
          ],
        ),
      ),
      data: (d) => _Body(data: d, s: s),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body({required this.data, required this.s});
  final PartnerData data;
  final AppStrings s;

  @override
  Widget build(BuildContext context) {
    final partner = data.partner;
    if (partner == null) {
      return InkWell(
        key: const Key('partner-pick'),
        borderRadius: BorderRadius.circular(14),
        onTap: () => context.push('/partner'),
        child: VmCard(
          child: Row(
            children: [
              const Text('🐾', style: TextStyle(fontSize: 32)),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  s.t(
                    'Pick your study partner and give it a name',
                    'നിങ്ങളുടെ സ്റ്റഡി പാർട്ണറെ തിരഞ്ഞെടുത്ത് പേരിടൂ',
                  ),
                  style: Theme.of(context).textTheme.titleSmall,
                ),
              ),
              const Icon(CupertinoIcons.chevron_forward),
            ],
          ),
        ),
      );
    }
    final next = partner.nextStageAt;
    return InkWell(
      key: const Key('partner-card'),
      borderRadius: BorderRadius.circular(14),
      onTap: () => context.push('/partner'),
      child: VmCard(
        child: Row(
          children: [
            Text(partner.kind.emoji, style: const TextStyle(fontSize: 38)),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    partner.nickname,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  if (data.promise != null)
                    Text(
                      key: const Key('partner-promise'),
                      promiseSentence(s, data.promise!, partnerName: partner.nickname),
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  Text(
                    next == null
                        ? s.t('Fully grown', 'പൂർണ്ണമായി വളർന്നു')
                        : s.t(
                            'Stage ${partner.stage} · grows at a $next-day streak',
                            'ഘട്ടം ${partner.stage} · $next ദിവസത്തെ സ്ട്രീക്കിൽ വളരും',
                          ),
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
              ),
            ),
            Semantics(
              label: s.t(
                '${data.streak} day streak, ${data.shields} of ${data.maxShields} shields. A shield covers one missed day; earn one every ${data.shieldEveryDays} days of a streak.',
                '${data.streak} ദിവസത്തെ സ്ട്രീക്ക്, ${data.maxShields}ൽ ${data.shields} ഷീൽഡ്. ഒരു ഷീൽഡ് ഒരു ദിവസം മുടങ്ങിയാൽ സംരക്ഷിക്കും; സ്ട്രീക്കിന്റെ ഓരോ ${data.shieldEveryDays} ദിവസത്തിലും ഒന്ന് നേടാം.',
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    '🔥 ${data.streak}',
                    key: const Key('partner-streak'),
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  Text(
                    '🛡 ${data.shields}/${data.maxShields}',
                    key: const Key('partner-shields'),
                    style: Theme.of(
                      context,
                    ).textTheme.bodySmall?.copyWith(color: VmColors.muted),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
