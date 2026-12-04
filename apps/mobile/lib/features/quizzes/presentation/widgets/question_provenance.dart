import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/theme/app_theme.dart';

/// Where a question came from: exam paper, date and answer-key status.
String provenanceLine(Map<String, dynamic> data, AppStrings s) {
  String text(String key) => data[key]?.toString().trim() ?? '';
  final source = text('source');
  final year = text('year');
  final paper = text('paperCode');
  final number = text('paperQuestionNo');
  final date = DateTime.tryParse(text('examDate'));
  String two(int n) => n.toString().padLeft(2, '0');
  return [
    source,
    if (year.isNotEmpty && !source.contains(year)) year,
    if (paper.isNotEmpty) '${s.t('Paper', 'പേപ്പർ')} $paper',
    if (number.isNotEmpty) '${s.t('Q', 'ചോദ്യം')} $number',
    // The date is a calendar day, so it is not shifted to local time.
    if (date != null)
      '${s.t('Exam', 'പരീക്ഷ')} ${two(date.day)}/${two(date.month)}/${date.year}',
    if (text('keyStatus') == 'PROVISIONAL')
      s.t('Provisional key', 'താൽക്കാലിക ഉത്തരസൂചിക'),
    if (text('keyStatus') == 'FINAL') s.t('Final key', 'അന്തിമ ഉത്തരസൂചിക'),
  ].where((part) => part.isNotEmpty).join(' · ');
}

class QuestionProvenance extends ConsumerWidget {
  const QuestionProvenance({super.key, required this.data, this.showLine = true});

  final Map<String, dynamic> data;
  final bool showLine;

  static Uri? _https(Object? value) {
    final uri = Uri.tryParse(value?.toString() ?? '');
    return uri != null && uri.scheme == 'https' ? uri : null;
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final line = showLine ? provenanceLine(data, s) : '';
    final links = [
      (s.t('Question paper', 'ചോദ്യപേപ്പർ'), _https(data['paperUrl'])),
      (s.t('Answer key', 'ഉത്തരസൂചിക'), _https(data['keyUrl'])),
    ].where((link) => link.$2 != null).toList();
    if (line.isEmpty && links.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (line.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(line, style: TextStyle(fontSize: 12, color: VmColors.muted)),
          ),
        if (links.isNotEmpty)
          Wrap(
            spacing: 8,
            children: [
              for (final (label, uri) in links)
                TextButton.icon(
                  onPressed: () => launchUrl(uri!, mode: LaunchMode.externalApplication),
                  icon: const Icon(CupertinoIcons.arrow_up_right_square, size: 16),
                  label: Text(label),
                ),
            ],
          ),
      ],
    );
  }
}
