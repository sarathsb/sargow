import 'package:flutter/material.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/ui/motion.dart';
import '../../data/quiz_models.dart';

/// Slides up under the options after a check: right or not, and why.
class VerdictPanel extends StatelessWidget {
  const VerdictPanel({super.key, required this.verdict, required this.strings});

  final AnswerVerdict verdict;
  final AppStrings strings;

  @override
  Widget build(BuildContext context) {
    final tone = verdict.correct ? VmColors.success : VmColors.danger;
    return VmReveal(
      dy: 16,
      child: Semantics(
        liveRegion: true,
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Color.alphaBlend(
              tone.withValues(alpha: 0.10),
              VmColors.card,
            ),
            borderRadius: BorderRadius.circular(14),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                verdict.correct
                    ? strings.t('Right', 'ശരി')
                    : strings.t('Not quite', 'ശരിയല്ല'),
                style: TextStyle(
                  color: tone,
                  fontSize: 17,
                  fontWeight: FontWeight.w600,
                ),
              ),
              if (verdict.explanation != null) ...[
                const SizedBox(height: 6),
                Text(
                  verdict.explanation!,
                  style: TextStyle(color: VmColors.inkSoft, height: 1.45),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
