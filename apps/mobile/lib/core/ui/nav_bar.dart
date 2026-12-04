import 'package:flutter/material.dart';
import '../theme/app_theme.dart';
import 'motion.dart';

class VmNavItem {
  const VmNavItem({
    required this.icon,
    required this.selectedIcon,
    required this.label,
  });
  final IconData icon;
  final IconData selectedIcon;
  final String label;
}

/// Floating dark pill nav. A cyan capsule slides under the active tab (no
/// bounce), the icon cross-fades 0.25 → 1, and each switch ticks a haptic.
class VmNavBar extends StatelessWidget {
  const VmNavBar({
    super.key,
    required this.items,
    required this.selected,
    required this.onSelected,
  });

  final List<VmNavItem> items;
  final int selected;
  final ValueChanged<int> onSelected;

  static const _height = 66.0;

  @override
  Widget build(BuildContext context) {
    final n = items.length;
    final reduced = VmMotion.reduced(context);
    final dur = reduced ? Duration.zero : VmMotion.base;
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 10),
        child: Container(
          height: _height,
          decoration: BoxDecoration(
            color: VmColors.navy,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: VmColors.navyLine.withValues(alpha: 0.8)),
            boxShadow: VmShadows.lifted,
          ),
          padding: const EdgeInsets.all(6),
          child: Stack(
            children: [
              AnimatedAlign(
                duration: dur,
                curve: VmMotion.curve,
                alignment: Alignment(
                  n == 1 ? 0 : -1 + 2 * selected / (n - 1),
                  0,
                ),
                child: FractionallySizedBox(
                  widthFactor: 1 / n,
                  heightFactor: 1,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: VmColors.cyan.withValues(alpha: 0.18),
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                ),
              ),
              Row(
                children: [
                  for (var i = 0; i < n; i++)
                    Expanded(
                      child: _Tab(
                        item: items[i],
                        active: i == selected,
                        onTap: () {
                          vmHaptic(VmHaptic.selection);
                          onSelected(i);
                        },
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab({required this.item, required this.active, required this.onTap});

  final VmNavItem item;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = active ? VmColors.cyan : VmColors.onNavyMuted;
    return Semantics(
      button: true,
      selected: active,
      label: item.label,
      child: ExcludeSemantics(
        child: VmPressable(
          onTap: onTap,
          scale: 0.9,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              AnimatedSwitcher(
                duration: VmMotion.reduced(context)
                    ? Duration.zero
                    : VmMotion.base,
                // The picked icon pops a little past its size, then settles.
                transitionBuilder: (child, a) => FadeTransition(
                  opacity: a,
                  child: ScaleTransition(
                    scale: Tween(begin: 0.25, end: 1.0).animate(
                      CurvedAnimation(parent: a, curve: Curves.easeOutBack),
                    ),
                    child: child,
                  ),
                ),
                child: Icon(
                  active ? item.selectedIcon : item.icon,
                  key: ValueKey(active),
                  color: color,
                  size: 23,
                ),
              ),
              const SizedBox(height: 3),
              AnimatedDefaultTextStyle(
                duration: VmMotion.base,
                style: Theme.of(context).textTheme.labelMedium!.copyWith(
                  fontSize: 11,
                  fontWeight: active ? FontWeight.w600 : FontWeight.w600,
                  color: color,
                ),
                // Six tabs share the width: larger text would cut the names off.
                child: MediaQuery.withClampedTextScaling(
                  maxScaleFactor: 1,
                  child: Text(
                    item.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
