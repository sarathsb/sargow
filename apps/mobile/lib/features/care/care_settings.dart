import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/theme/app_theme.dart';
import 'eye_care.dart';

/// Settings block for Sargow Care: eye care tint, text size, eye breaks, and
/// a plain statement of Night Quiet.
class CareSettings extends ConsumerWidget {
  const CareSettings({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final care = ref.watch(eyeCareProvider);
    final notifier = ref.read(eyeCareProvider.notifier);
    final labels = {
      EyeCareMode.off: s.t('Off', 'ഓഫ്'),
      EyeCareMode.auto: s.t('Evenings', 'വൈകുന്നേരങ്ങളിൽ'),
      EyeCareMode.on: s.t('Always', 'എപ്പോഴും'),
    };
    final sizes = [
      s.t('Small', 'ചെറുത്'),
      s.t('Normal', 'സാധാരണ'),
      s.t('Large', 'വലുത്'),
      s.t('Larger', 'കൂടുതൽ വലുത്'),
    ];
    // A Material (not a decorated box) so the tiles inside can show their taps.
    return Material(
      color: VmColors.card,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: BorderSide(color: VmColors.line),
      ),
      child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            s.t('Eye care', 'കണ്ണിന്റെ സംരക്ഷണം'),
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 4),
          Text(
            s.t(
              'A warm tint with less blue light, easier on the eyes at night.',
              'നീല വെളിച്ചം കുറഞ്ഞ ഒരു ഊഷ്മള നിറം; രാത്രി കണ്ണിന് സുഖകരം.',
            ),
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            children: [
              for (final m in EyeCareMode.values)
                ChoiceChip(
                  key: Key('care-mode-${m.name}'),
                  selected: care.mode == m,
                  label: Text(labels[m]!),
                  onSelected: (_) => notifier.setMode(m),
                ),
            ],
          ),
          const SizedBox(height: 14),
          Text(s.t('Text size', 'അക്ഷര വലുപ്പം'), style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            children: [
              for (var i = 0; i < kTextScales.length; i++)
                ChoiceChip(
                  key: Key('care-size-$i'),
                  selected: care.textScale == kTextScales[i],
                  label: Text(sizes[i]),
                  onSelected: (_) => notifier.setTextScale(kTextScales[i]),
                ),
            ],
          ),
          const SizedBox(height: 6),
          SwitchListTile(
            key: const Key('care-breaks'),
            contentPadding: EdgeInsets.zero,
            value: care.breaks,
            onChanged: notifier.setBreaks,
            activeThumbColor: VmColors.brand,
            title: Text(s.t('Eye breaks while studying', 'പഠിക്കുമ്പോൾ കണ്ണിന് ഇടവേള')),
            subtitle: Text(
              s.t(
                'Every 20 minutes: look 6 metres away for 20 seconds.',
                'ഓരോ 20 മിനിറ്റിലും: 6 മീറ്റർ അകലേക്ക് 20 സെക്കൻഡ് നോക്കുക.',
              ),
            ),
          ),
          const Divider(),
          Row(
            children: [
              const Text('🌙'),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  s.t(
                    'Night Quiet: Sargow never sends notifications between 10 PM and 7 AM.',
                    'നൈറ്റ് ക്വയറ്റ്: രാത്രി 10 മുതൽ രാവിലെ 7 വരെ സർഗോ അറിയിപ്പുകൾ അയയ്ക്കില്ല.',
                  ),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ),
            ],
          ),
        ],
      ),
      ),
    );
  }
}
