import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/network/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/ui/vm_widgets.dart';

class GkFact {
  const GkFact({required this.text, this.category});

  /// Null when no fact is published.
  static GkFact? fromJson(Object? data) {
    if (data is! Map) return null;
    final t = data['text'];
    if (t is! Map || (t['en'] ?? '').toString().isEmpty) return null;
    return GkFact(
      text: {for (final e in t.entries) e.key.toString(): e.value.toString()},
      category: data['category']?.toString(),
    );
  }

  final Map<String, String> text;
  final String? category;
}

/// Today's fact. A failed call is simply no card: this is a nicety, never an error screen.
final gkFactProvider = FutureProvider<GkFact?>((ref) async {
  final res = await ref.watch(apiClientProvider).get('/gk/today');
  return GkFact.fromJson(res['data']);
});

class FactOfTheDayCard extends ConsumerWidget {
  const FactOfTheDayCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final fact = ref.watch(gkFactProvider).asData?.value;
    if (fact == null) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    final text = (s.ml ? fact.text['ml'] : null) ?? fact.text['en'] ?? '';
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: VmCard(
        radius: 16,
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              s.t('Fact of the day', 'ഇന്നത്തെ അറിവ്') +
                  (fact.category == null ? '' : ' · ${fact.category}'),
              style: TextStyle(
                color: VmColors.muted,
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 6),
            Text(text, key: const ValueKey('fact-text')),
          ],
        ),
      ),
    );
  }
}
