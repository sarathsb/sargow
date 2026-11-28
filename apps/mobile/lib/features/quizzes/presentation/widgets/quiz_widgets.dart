import 'package:flutter/material.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/ui/motion.dart';

class QuestionNavigatorSheet extends StatelessWidget {
  const QuestionNavigatorSheet({
    super.key,
    required this.count,
    required this.currentIndex,
    required this.isAnswered,
    required this.isMarked,
    required this.onSelect,
  });

  final int count;
  final int currentIndex;
  final bool Function(int index) isAnswered;
  final bool Function(int index) isMarked;
  final ValueChanged<int> onSelect;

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
                _Legend(label: 'Answered', icon: Icons.check_circle_outline),
                _Legend(label: 'Unanswered', icon: Icons.circle_outlined),
                _Legend(label: 'Marked', icon: Icons.flag_outlined),
              ],
            ),
            const SizedBox(height: 16),
            Wrap(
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
                              fontWeight: FontWeight.w700,
                              color: answered
                                  ? VmColors.tealText
                                  : Theme.of(context).colorScheme.onSurface,
                            ),
                          ),
                          if (marked)
                            const Positioned(
                              top: 2,
                              right: 2,
                              child: Icon(Icons.flag, size: 14, color: VmColors.marigoldText),
                            ),
                        ],
                      ),
                    ),
                  ),
                );
              }),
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

class OptionTile extends StatelessWidget {
  const OptionTile({
    super.key,
    required this.label,
    required this.text,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final String text;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: selected,
      label: 'Option $label: $text',
      child: VmPressable(
        onTap: onTap,
        haptic: VmHaptic.selection,
        scale: 0.97,
        child: AnimatedContainer(
          duration: VmMotion.base,
          curve: VmMotion.curve,
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            border: Border.all(
              color: selected ? VmColors.marigold : VmColors.line,
              width: 2,
            ),
            color: selected ? VmColors.accentSoft : VmColors.white,
            boxShadow: selected ? null : VmShadows.card,
          ),
          child: Row(
            children: [
              Container(
                width: 32,
                height: 32,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(10),
                  color: selected ? VmColors.marigold : VmColors.sand,
                ),
                child: Text(
                  label,
                  style: TextStyle(
                    color: VmColors.navy,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  text,
                  style: Theme.of(context).textTheme.bodyLarge,
                ),
              ),
              if (selected)
                const Icon(Icons.check, color: VmColors.navy),
            ],
          ),
        ),
      ),
    );
  }
}

String formatDuration(int? totalSeconds) {
  if (totalSeconds == null) return '—';
  final m = totalSeconds ~/ 60;
  final s = totalSeconds % 60;
  return '${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
}
