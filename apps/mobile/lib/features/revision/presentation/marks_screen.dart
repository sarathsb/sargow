import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../quizzes/presentation/widgets/share_result.dart';
import '../data/revision_api.dart';

/// How many theory marks a subject still needs, and a card to share.
class MarksScreen extends ConsumerStatefulWidget {
  const MarksScreen({super.key});

  @override
  ConsumerState<MarksScreen> createState() => _MarksScreenState();
}

class _MarksScreenState extends ConsumerState<MarksScreen> {
  final _theoryMax = TextEditingController(text: '80');
  final _internalMax = TextEditingController(text: '20');
  final _internal = TextEditingController(text: '20');
  int _target = 90;

  @override
  void dispose() {
    _theoryMax.dispose();
    _internalMax.dispose();
    _internal.dispose();
    super.dispose();
  }

  Widget _field(TextEditingController controller, String label) => TextField(
    controller: controller,
    keyboardType: TextInputType.number,
    inputFormatters: [
      FilteringTextInputFormatter.digitsOnly,
      LengthLimitingTextInputFormatter(3),
    ],
    decoration: InputDecoration(labelText: label),
    onChanged: (_) => setState(() {}),
  );

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final theoryMax = int.tryParse(_theoryMax.text);
    final internalMax = int.tryParse(_internalMax.text);
    final internal = int.tryParse(_internal.text);
    String? answer;
    var reachable = false;
    if (theoryMax != null &&
        theoryMax > 0 &&
        internalMax != null &&
        internal != null &&
        internal <= internalMax) {
      final needed = theoryMarksNeeded(
        theoryMax: theoryMax,
        internalMax: internalMax,
        internal: internal,
        targetPercent: _target,
      );
      reachable = needed <= theoryMax;
      answer = reachable
          ? s.t(
              'I need $needed of $theoryMax in theory for $_target%',
              '$_target% കിട്ടാൻ തിയറിയിൽ $theoryMax-ൽ $needed വേണം',
            )
          : s.t(
              '$_target% is out of reach with these marks.',
              'ഈ മാർക്കിൽ $_target% കിട്ടില്ല.',
            );
    }
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Marks calculator', 'മാർക്ക് കണക്ക്'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _field(_theoryMax, s.t('Theory maximum', 'തിയറി ആകെ മാർക്ക്')),
          _field(
            _internalMax,
            s.t('CE and practical maximum', 'CE, പ്രാക്ടിക്കൽ ആകെ'),
          ),
          _field(
            _internal,
            s.t('CE and practical you expect', 'CE, പ്രാക്ടിക്കൽ പ്രതീക്ഷ'),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            children: [
              for (final (percent, grade) in const [
                (90, 'A+'),
                (80, 'A'),
                (70, 'B+'),
                (60, 'B'),
              ])
                ChoiceChip(
                  label: Text('$grade ($percent%)'),
                  selected: _target == percent,
                  onSelected: (_) => setState(() => _target = percent),
                ),
            ],
          ),
          const SizedBox(height: 16),
          if (answer != null && reachable)
            ShareResult(
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Text(
                    answer,
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                ),
              ),
            )
          else if (answer != null)
            Text(answer)
          else
            Text(s.t('Check the marks entered.', 'മാർക്ക് പരിശോധിക്കൂ.')),
          const SizedBox(height: 8),
          Text(
            s.t(
              'A guide only. Pass rules and grades are as the official '
                  'notice says.',
              'ഒരു സൂചന മാത്രം. ഔദ്യോഗിക നിയമങ്ങൾ പരിശോധിക്കൂ.',
            ),
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ],
      ),
    );
  }
}
