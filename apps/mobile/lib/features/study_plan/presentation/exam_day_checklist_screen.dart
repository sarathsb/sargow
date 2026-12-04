import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/ui/loading.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/session/session_provider.dart';
import '../data/study_plan_api.dart';

class ChecklistSection {
  const ChecklistSection(this.titleEn, this.titleMl, this.items);
  final String titleEn;
  final String titleMl;

  /// (English, Malayalam)
  final List<(String, String)> items;
}

ChecklistSection checklistSectionFromJson(Map<String, dynamic> json) {
  String text(Object? raw, String lang) =>
      (raw as Map?)?[lang]?.toString() ?? '';
  return ChecklistSection(
    text(json['title'], 'en'),
    text(json['title'], 'ml'),
    [
      for (final item in (json['items'] as List?) ?? const [])
        (text(item, 'en'), text(item, 'ml')),
    ],
  );
}

/// The staff-edited list, or the built-in one when there is none (and in demo mode).
final examChecklistProvider =
    FutureProvider.autoDispose<List<ChecklistSection>>((ref) async {
      if (ref.watch(sessionProvider).isDemo) return examDaySections;
      final saved = await ref.watch(studyPlanApiProvider).examChecklist();
      return saved?.map(checklistSectionFromJson).toList() ?? examDaySections;
    });

/// Same list for every exam. Ticks last only while the screen is open.
const examDaySections = [
  ChecklistSection('The night before', 'തലേന്ന് രാത്രി', [
    (
      'Hall ticket, pens, pencil and scale packed',
      'ഹാൾ ടിക്കറ്റ്, പേന, പെൻസിൽ, സ്കെയിൽ ബാഗിൽ വെച്ചു',
    ),
    (
      'Revised short notes only, no new chapters',
      'ചെറിയ നോട്ടുകൾ മാത്രം നോക്കി, പുതിയ അധ്യായം ഇല്ല',
    ),
    (
      'Checked the date, time and exam centre',
      'തീയതി, സമയം, പരീക്ഷാ കേന്ദ്രം എന്നിവ ഉറപ്പാക്കി',
    ),
    ('Sleep 7 to 8 hours', '7 മുതൽ 8 മണിക്കൂർ ഉറങ്ങുക'),
  ]),
  ChecklistSection('Exam morning', 'പരീക്ഷാ ദിവസം രാവിലെ', [
    ('Had breakfast', 'പ്രഭാതഭക്ഷണം കഴിച്ചു'),
    ('Hall ticket and ID with me', 'ഹാൾ ടിക്കറ്റും ഐഡിയും കൈവശമുണ്ട്'),
    ('Transparent water bottle', 'സുതാര്യമായ വെള്ളക്കുപ്പി'),
    (
      'Reach the centre 30 minutes early',
      '30 മിനിറ്റ് മുൻപ് കേന്ദ്രത്തിൽ എത്തുക',
    ),
  ]),
  ChecklistSection('In the hall', 'പരീക്ഷാ ഹാളിൽ', [
    (
      'Use the cool-off time to read the whole paper',
      'കൂൾ ഓഫ് സമയത്ത് ചോദ്യപേപ്പർ മുഴുവൻ വായിക്കുക',
    ),
    ('Start with what you know best', 'നന്നായി അറിയാവുന്നതിൽ നിന്ന് തുടങ്ങുക'),
    (
      'Match answer length to the marks',
      'മാർക്കിന് അനുസരിച്ച് ഉത്തരത്തിന്റെ നീളം',
    ),
    (
      'Keep 10 minutes at the end to check',
      'അവസാനം പരിശോധിക്കാൻ 10 മിനിറ്റ് മാറ്റിവെക്കുക',
    ),
  ]),
];

class ExamDayChecklistScreen extends ConsumerStatefulWidget {
  const ExamDayChecklistScreen({super.key});

  @override
  ConsumerState<ExamDayChecklistScreen> createState() => _State();
}

class _State extends ConsumerState<ExamDayChecklistScreen> {
  final Set<String> _ticked = {};

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: Text(s.t('Exam-day checklist', 'പരീക്ഷാ ദിന ചെക്ക്‌ലിസ്റ്റ്')),
      ),
      body: ref
          .watch(examChecklistProvider)
          .when(
            loading: () => const VmLoading(),
            error: (_, _) => Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    s.t(
                      'Could not load the checklist.',
                      'ചെക്ക്‌ലിസ്റ്റ് ലോഡ് ചെയ്യാനായില്ല.',
                    ),
                  ),
                  TextButton(
                    onPressed: () => ref.invalidate(examChecklistProvider),
                    child: Text(s.t('Try again', 'വീണ്ടും ശ്രമിക്കുക')),
                  ),
                ],
              ),
            ),
            data: (sections) => ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
              children: [
                for (final sec in sections) ...[
                  Text(
                    s.t(sec.titleEn, sec.titleMl),
                    style: theme.textTheme.titleMedium,
                  ),
                  for (final item in sec.items)
                    CheckboxListTile(
                      contentPadding: EdgeInsets.zero,
                      value: _ticked.contains(item.$1),
                      onChanged: (v) => setState(() {
                        if (v == true) {
                          _ticked.add(item.$1);
                        } else {
                          _ticked.remove(item.$1);
                        }
                      }),
                      title: Text(s.t(item.$1, item.$2)),
                    ),
                  const SizedBox(height: 12),
                ],
                Text(
                  s.t(
                    'Always confirm with your school and your hall ticket.',
                    'സ്കൂളിലും ഹാൾ ടിക്കറ്റിലും എപ്പോഴും ഉറപ്പാക്കുക.',
                  ),
                  style: theme.textTheme.bodySmall,
                ),
              ],
            ),
          ),
    );
  }
}
