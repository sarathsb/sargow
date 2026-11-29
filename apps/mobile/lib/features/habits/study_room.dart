import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/app_strings.dart';
import '../partner/data/partner_api.dart';
import '../../core/ui/loading.dart';

class RoomItem {
  const RoomItem(this.emoji, this.unlockAt, this.en, this.ml);
  final String emoji;

  /// Longest-streak days needed. Longest, so a missed day never takes an item away.
  final int unlockAt;
  final String en;
  final String ml;
}

const roomItems = [
  RoomItem('🛏️', 0, 'Your desk', 'നിന്റെ മേശ'),
  RoomItem('💡', 3, 'Study lamp', 'പഠന വിളക്ക്'),
  RoomItem('🪴', 7, 'Plant pot', 'ചെടിച്ചട്ടി'),
  RoomItem('📚', 14, 'Bookshelf', 'പുസ്തകഷെൽഫ്'),
  RoomItem('🖼️', 21, 'Wall poster', 'ചുമർ പോസ്റ്റർ'),
  RoomItem('🏆', 30, 'Trophy', 'ട്രോഫി'),
  RoomItem('✨', 60, 'Fairy lights', 'ദീപാലങ്കാരം'),
];

List<RoomItem> unlockedItems(int longestStreak) => [
  for (final i in roomItems)
    if (longestStreak >= i.unlockAt) i,
];

/// My Study Room: grows as the longest streak grows. Nothing is ever taken away.
class StudyRoomScreen extends ConsumerWidget {
  const StudyRoomScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final data = ref.watch(partnerProvider);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('My Study Room', 'എന്റെ പഠനമുറി'))),
      body: data.when(
        loading: () => const VmLoading(shape: VmLoadingShape.grid),
        error: (_, _) => Center(
          child: TextButton(
            onPressed: () => ref.invalidate(partnerProvider),
            child: Text(s.t('Could not load. Try again', 'ലോഡ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കൂ')),
          ),
        ),
        data: (d) {
          final have = unlockedItems(d.longestStreak);
          return ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Container(
                key: const Key('room-view'),
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.surfaceContainerHighest,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 16,
                  runSpacing: 12,
                  children: [for (final i in have) Text(i.emoji, style: const TextStyle(fontSize: 44))],
                ),
              ),
              const SizedBox(height: 16),
              Text(
                s.t(
                  'Study on more days to add things to your room. Your best streak: ${d.longestStreak} days.',
                  'കൂടുതൽ ദിവസം പഠിച്ച് മുറിയിൽ സാധനങ്ങൾ ചേർക്കൂ. നിന്റെ ഏറ്റവും നല്ല സ്ട്രീക്ക്: ${d.longestStreak} ദിവസം.',
                ),
              ),
              const SizedBox(height: 12),
              for (final i in roomItems)
                ListTile(
                  leading: Text(
                    d.longestStreak >= i.unlockAt ? i.emoji : '🔒',
                    style: const TextStyle(fontSize: 26),
                  ),
                  title: Text(s.ml ? i.ml : i.en),
                  subtitle: d.longestStreak >= i.unlockAt
                      ? null
                      : Text(s.t('Unlocks at ${i.unlockAt} days', '${i.unlockAt} ദിവസത്തിൽ തുറക്കും')),
                ),
            ],
          );
        },
      ),
    );
  }
}
