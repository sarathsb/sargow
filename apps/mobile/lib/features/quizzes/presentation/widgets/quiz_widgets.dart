import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import '../../../../core/theme/app_theme.dart';

class QuestionNavigatorSheet extends StatelessWidget {
  const QuestionNavigatorSheet({
    super.key,
    required this.count,
    required this.currentIndex,
    required this.isAnswered,
    required this.isMarked,
    required this.onSelect,
    required this.submitLabel,
    required this.onSubmit,
  });

  final int count;
  final int currentIndex;
  final bool Function(int index) isAnswered;
  final bool Function(int index) isMarked;
  final ValueChanged<int> onSelect;
  final String submitLabel;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Question navigator',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 12,
              runSpacing: 8,
              children: const [
                _Legend(label: 'Answered', icon: CupertinoIcons.checkmark_circle),
                _Legend(label: 'Unanswered', icon: CupertinoIcons.circle),
                _Legend(label: 'Marked', icon: CupertinoIcons.flag),
              ],
            ),
            const SizedBox(height: 16),
            Flexible(
              child: SingleChildScrollView(
                child: Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: List.generate(count, (index) {
                    final answered = isAnswered(index);
                    final marked = isMarked(index);
                    final selected = index == currentIndex;
                    return Semantics(
                      button: true,
                      label:
                          'Question ${index + 1}, ${answered ? 'answered' : 'unanswered'}${marked ? ', marked for review' : ''}',
                      child: InkWell(
                        onTap: () => onSelect(index),
                        borderRadius: BorderRadius.circular(10),
                        child: Ink(
                          width: 48,
                          height: 48,
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(
                              color: selected
                                  ? Theme.of(context).colorScheme.primary
                                  : Theme.of(context).dividerColor,
                              width: selected ? 2 : 1,
                            ),
                            color: answered
                                ? VmColors.tealTint
                                : Theme.of(context).colorScheme.surface,
                          ),
                          child: Stack(
                            alignment: Alignment.center,
                            children: [
                              Text(
                                '${index + 1}',
                                style: TextStyle(
                                  fontWeight: FontWeight.w600,
                                  color: answered
                                      ? VmColors.tealText
                                      : Theme.of(context).colorScheme.onSurface,
                                ),
                              ),
                              if (marked)
                                Positioned(
                                  top: 2,
                                  right: 2,
                                  child: Icon(
                                    CupertinoIcons.flag_fill,
                                    size: 14,
                                    color: VmColors.marigoldText,
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }),
                ),
              ),
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: FilledButton(onPressed: onSubmit, child: Text(submitLabel)),
            ),
          ],
        ),
      ),
    );
  }
}

class _Legend extends StatelessWidget {
  const _Legend({required this.label, required this.icon});
  final String label;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: Theme.of(context).colorScheme.primary),
        const SizedBox(width: 4),
        Text(label, style: Theme.of(context).textTheme.bodySmall),
      ],
    );
  }
}

String formatDuration(int? totalSeconds) {
  if (totalSeconds == null) return '—';
  final m = totalSeconds ~/ 60;
  final s = totalSeconds % 60;
  return '${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
}
