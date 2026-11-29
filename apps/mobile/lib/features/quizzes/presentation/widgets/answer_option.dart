import 'package:flutter/material.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../../core/ui/motion.dart';
import '../../../../core/ui/notebook.dart';

enum AnswerMark { none, picked, right, wrong }

/// One line of the answer sheet: a letter bubble and the answer. The bubble
/// fills when picked; a checked answer gets a hand-drawn tick or cross.
class AnswerOption extends StatelessWidget {
  const AnswerOption({
    super.key,
    required this.letter,
    required this.text,
    required this.mark,
    this.onTap,
  });

  final String letter;
  final String text;
  final AnswerMark mark;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final tone = switch (mark) {
      AnswerMark.right => VmColors.success,
      AnswerMark.wrong => VmColors.danger,
      AnswerMark.picked => VmColors.brand,
      AnswerMark.none => VmColors.line,
    };
    final filled = mark != AnswerMark.none;
    return Semantics(
      button: onTap != null,
      selected: filled,
      label:
          'Option $letter: $text'
          '${mark == AnswerMark.right ? ', correct' : ''}'
          '${mark == AnswerMark.wrong ? ', not correct' : ''}',
      excludeSemantics: true,
      child: VmPressable(
        onTap: onTap,
        haptic: VmHaptic.selection,
        scale: 0.98,
        child: AnimatedContainer(
          duration: VmMotion.base,
          curve: VmMotion.curve,
          constraints: const BoxConstraints(minHeight: 60),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          decoration: BoxDecoration(
            color: filled
                ? Color.alphaBlend(tone.withValues(alpha: 0.10), VmColors.card)
                : VmColors.card,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: tone, width: filled ? 2 : 1),
          ),
          child: Row(
            children: [
              AnimatedContainer(
                duration: VmMotion.base,
                curve: VmMotion.curve,
                width: 32,
                height: 32,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: filled ? tone : Colors.transparent,
                  border: Border.all(
                    color: filled ? tone : VmColors.muted,
                    width: 1.5,
                  ),
                ),
                child: Text(
                  letter,
                  textScaler: TextScaler.noScaling,
                  style: TextStyle(
                    fontWeight: FontWeight.w600,
                    color: filled ? VmColors.card : VmColors.muted,
                  ),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Text(
                  text,
                  style: TextStyle(
                    color: VmColors.ink,
                    fontSize: 15,
                    height: 1.35,
                  ),
                ),
              ),
              if (mark == AnswerMark.right || mark == AnswerMark.wrong) ...[
                const SizedBox(width: 8),
                VmPenMark(
                  mark == AnswerMark.right ? VmMark.tick : VmMark.cross,
                  color: tone,
                  width: 26,
                  height: 26,
                  stroke: 3,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
