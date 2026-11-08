import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/mock/learning_demo_data.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';

/// Demo mode only: sample teachers, nothing is booked.
class DemoClassesScreen extends ConsumerWidget {
  const DemoClassesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final isDemo = ref.watch(sessionProvider).isDemo;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Online classes', 'ഓൺലൈൻ ക്ലാസുകൾ'))),
      body: isDemo
          ? ListView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
              children: [
                const DemoBanner(),
                for (final t in LearningDemoData.teachers)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: _TeacherCard(teacher: t),
                  ),
              ],
            )
          : Center(
              child: VmComingSoon(
                icon: Icons.videocam_outlined,
                title: s.t(
                  'Online classes are coming soon',
                  'ഓൺലൈൻ ക്ലാസുകൾ ഉടൻ വരുന്നു',
                ),
                message: s.t(
                  'You will be able to find verified teachers, see when they are free and book a class here.',
                  'പരിശോധിച്ച അധ്യാപകരെ കണ്ടെത്താനും അവരുടെ സമയം നോക്കി ക്ലാസ് ബുക്ക് ചെയ്യാനും ഇവിടെ കഴിയും.',
                ),
              ),
            ),
    );
  }
}

class _TeacherCard extends ConsumerWidget {
  const _TeacherCard({required this.teacher});
  final Map<String, dynamic> teacher;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return VmCard(
      radius: 18,
      padding: const EdgeInsets.all(12),
      onTap: () => showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        backgroundColor: VmColors.paper,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        builder: (_) => BookingSheet(teacher: teacher, strings: s),
      ),
      child: Row(
        children: [
          VmIconTile(
            label: teacher['initials'] as String,
            size: 52,
            radius: 16,
            color: VmColors.marigold,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  teacher['name'] as String,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                    color: VmColors.navy,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  teacher['qualification'] as String,
                  style: const TextStyle(fontSize: 12, color: VmColors.muted),
                ),
                const SizedBox(height: 2),
                Text(
                  '★ ${teacher['rating']} (${teacher['reviews']}) · ${teacher['languages']}',
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: VmColors.navy,
                  ),
                ),
              ],
            ),
          ),
          const Icon(Icons.chevron_right, color: VmColors.muted),
        ],
      ),
    );
  }
}

/// Demo-only: confirming shows a notice, nothing is booked or charged.
class BookingSheet extends StatefulWidget {
  const BookingSheet({super.key, required this.teacher, required this.strings});
  final Map<String, dynamic> teacher;
  final AppStrings strings;

  @override
  State<BookingSheet> createState() => _BookingSheetState();
}

class _BookingSheetState extends State<BookingSheet> {
  static const _days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  static const _slots = [
    '4:00 PM',
    '5:00 PM',
    '6:00 PM',
    '7:00 PM',
    '8:00 PM',
    '9:00 PM',
  ];

  int _day = 1;
  int? _slot;

  bool _taken(int slot) =>
      (_day.isOdd ? const [3] : const [0, 4]).contains(slot);

  @override
  Widget build(BuildContext context) {
    final s = widget.strings;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 18, 20, 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              widget.teacher['name'] as String,
              style: const TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w800,
                color: VmColors.navy,
              ),
            ),
            const SizedBox(height: 14),
            Text(s.t('Pick a day', 'ദിവസം തിരഞ്ഞെടുക്കുക'), style: _label),
            const SizedBox(height: 8),
            VmPillTabs(
              labels: _days,
              selected: _day,
              onSelected: (i) => setState(() {
                _day = i;
                _slot = null;
              }),
            ),
            const SizedBox(height: 14),
            Text(
              s.t('Available slots · 45 min', 'ലഭ്യമായ സമയം · 45 മിനിറ്റ്'),
              style: _label,
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final (i, label) in _slots.indexed)
                  _slotButton(s, i, label),
              ],
            ),
            const SizedBox(height: 12),
            Text(
              s.t(
                'Classes with students under 18 are recorded for safety.',
                '18 വയസ്സിൽ താഴെയുള്ളവരുടെ ക്ലാസുകൾ സുരക്ഷയ്ക്കായി റെക്കോർഡ് ചെയ്യും.',
              ),
              style: const TextStyle(fontSize: 12, color: VmColors.muted),
            ),
            const SizedBox(height: 14),
            FilledButton(
              onPressed: _slot == null
                  ? null
                  : () {
                      Navigator.pop(context);
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          content: Text(
                            s.t(
                              'Demo mode: no class was booked.',
                              'ഡെമോ മോഡ്: ക്ലാസ് ബുക്ക് ചെയ്തിട്ടില്ല.',
                            ),
                          ),
                        ),
                      );
                    },
              child: Text(
                _slot == null
                    ? s.t('Choose a slot', 'സമയം തിരഞ്ഞെടുക്കുക')
                    : s.t(
                        'Book ${_slots[_slot!]}',
                        '${_slots[_slot!]} ബുക്ക് ചെയ്യുക',
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  static const _label = TextStyle(
    fontSize: 14,
    fontWeight: FontWeight.w800,
    color: VmColors.navy,
  );

  Widget _slotButton(AppStrings s, int i, String label) {
    final taken = _taken(i);
    final picked = _slot == i;
    return Material(
      color: picked
          ? VmColors.marigold
          : (taken ? VmColors.sand : VmColors.white),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: picked ? VmColors.navy : VmColors.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: taken ? null : () => setState(() => _slot = i),
        child: Container(
          width: 104,
          height: 48,
          alignment: Alignment.center,
          child: Text(
            taken ? s.t('$label\nbooked', '$label\nബുക്ക്ഡ്') : label,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: taken ? 11 : 14,
              fontWeight: FontWeight.w700,
              color: taken ? VmColors.muted : VmColors.navy,
            ),
          ),
        ),
      ),
    );
  }
}
