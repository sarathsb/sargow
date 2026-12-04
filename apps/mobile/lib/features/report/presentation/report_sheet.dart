import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/toast.dart';
import '../data/report_api.dart';

/// "Report" on a question card. Opens the sheet below.
class ReportQuestionButton extends ConsumerWidget {
  const ReportQuestionButton({super.key, required this.questionId});

  final String questionId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.watch(reportEnabledProvider)) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    return Align(
      alignment: Alignment.centerRight,
      child: TextButton.icon(
        style: TextButton.styleFrom(
          foregroundColor: VmColors.muted,
          minimumSize: const Size(48, 44),
        ),
        icon: const Icon(CupertinoIcons.flag, size: 18),
        label: Text(s.t('Report', 'റിപ്പോർട്ട്')),
        onPressed: () => showModalBottomSheet<void>(
          context: context,
          isScrollControlled: true,
          showDragHandle: true,
          builder: (_) => _ReportSheet(questionId: questionId),
        ),
      ),
    );
  }
}

class _ReportSheet extends ConsumerStatefulWidget {
  const _ReportSheet({required this.questionId});

  final String questionId;

  @override
  ConsumerState<_ReportSheet> createState() => _ReportSheetState();
}

class _ReportSheetState extends ConsumerState<_ReportSheet> {
  final _note = TextEditingController();
  String? _reason;
  bool _sending = false;
  bool _failed = false;
  bool _gone = false;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final reason = _reason;
    if (reason == null || _sending) return;
    final s = ref.read(appStringsProvider);
    // Taken before the await: the sheet is gone by the time the toast shows.
    final overlay = Overlay.of(context, rootOverlay: true);
    final navigator = Navigator.of(context);
    setState(() {
      _sending = true;
      _failed = false;
    });
    try {
      final note = _note.text.trim();
      final already = await ref
          .read(reportApiProvider)
          .send(widget.questionId, reason, note.isEmpty ? null : note);
      if (mounted) navigator.pop();
      VmToast.showOn(
        overlay,
        already
            ? s.t("You've already reported this", 'നിങ്ങൾ ഇത് നേരത്തെ റിപ്പോർട്ട് ചെയ്തു')
            : s.t("Thanks, we'll check it", 'നന്ദി, ഞങ്ങൾ പരിശോധിക്കും'),
        type: VmToastType.success,
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _sending = false;
        // 404: the question was withdrawn, so trying again cannot work.
        _gone = e is DioException && e.response?.statusCode == 404;
        _failed = !_gone;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final reasons = {
      'WRONG_ANSWER': s.t('Wrong answer', 'ഉത്തരം തെറ്റാണ്'),
      'WRONG_EXPLANATION': s.t('Wrong explanation', 'വിശദീകരണം തെറ്റാണ്'),
      'TYPO': s.t('Spelling mistake', 'അക്ഷരത്തെറ്റ്'),
      'OUTDATED': s.t('Out of date', 'കാലഹരണപ്പെട്ടത്'),
      'BROKEN_CONTENT': s.t('Not showing properly', 'ശരിയായി കാണുന്നില്ല'),
      'OTHER': s.t('Other', 'മറ്റുള്ളവ'),
    };
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          16,
          0,
          16,
          16 + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              s.t("What's wrong with this question?", 'ഈ ചോദ്യത്തിൽ എന്താണ് പ്രശ്നം?'),
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final entry in reasons.entries)
                  ChoiceChip(
                    label: Text(entry.value),
                    selected: _reason == entry.key,
                    onSelected: (_) => setState(() => _reason = entry.key),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _note,
              maxLength: 500,
              minLines: 2,
              maxLines: 4,
              decoration: InputDecoration(
                labelText: s.t('Add a note (optional)', 'കുറിപ്പ് ചേർക്കുക (വേണമെങ്കിൽ)'),
              ),
            ),
            if (_failed) ...[
              Text(
                s.t('Could not send. Try again.', 'അയയ്ക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.'),
                style: TextStyle(color: VmColors.danger),
              ),
              const SizedBox(height: 8),
            ],
            if (_gone) ...[
              Text(
                s.t('This question is no longer available.', 'ഈ ചോദ്യം ഇപ്പോൾ ലഭ്യമല്ല.'),
                style: TextStyle(color: VmColors.danger),
              ),
              const SizedBox(height: 8),
            ],
            FilledButton(
              onPressed: _reason == null || _sending || _gone ? null : _submit,
              child: Text(s.t('Send report', 'റിപ്പോർട്ട് അയയ്ക്കുക')),
            ),
          ],
        ),
      ),
    );
  }
}
