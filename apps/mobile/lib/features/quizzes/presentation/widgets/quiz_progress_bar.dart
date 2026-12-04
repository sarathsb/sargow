import 'package:flutter/material.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../../core/ui/motion.dart';

/// One segment per question: green or red once checked, blue once answered.
class QuizProgressBar extends StatelessWidget {
  const QuizProgressBar({
    super.key,
    required this.current,
    required this.results,
    this.answered = const [],
  });

  final int current;

  /// true right, false wrong, null not checked.
  final List<bool?> results;
  final List<bool> answered;

  Color _color(int i) {
    final result = results[i];
    if (result != null) return result ? VmColors.success : VmColors.danger;
    if (i < answered.length && answered[i]) return VmColors.brand;
    return i == current
        ? VmColors.brand.withValues(alpha: 0.35)
        : VmColors.line;
  }

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Question ${current + 1} of ${results.length}',
      child: Row(
        children: [
          for (var i = 0; i < results.length; i++)
            Expanded(
              child: AnimatedContainer(
                duration: VmMotion.base,
                curve: VmMotion.curve,
                height: i == current ? 8 : 5,
                // Long papers would otherwise be all gaps.
                margin: EdgeInsets.symmetric(
                  horizontal: results.length > 30 ? 0.25 : 1.5,
                ),
                decoration: BoxDecoration(
                  color: _color(i),
                  borderRadius: BorderRadius.circular(4),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
