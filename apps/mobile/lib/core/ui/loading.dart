import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'motion.dart';

enum VmLoadingShape { list, detail, grid, profile }

/// Placeholder shaped like the page that is coming.
class VmLoading extends StatelessWidget {
  const VmLoading({super.key, this.shape = VmLoadingShape.list});

  final VmLoadingShape shape;

  @override
  Widget build(BuildContext context) {
    const gap = SizedBox(height: 12);
    const card = VmSkeleton(height: 72, radius: 14);
    const line = VmSkeleton(height: 14, radius: 7);
    const title = Align(
      alignment: Alignment.centerLeft,
      child: VmSkeleton(height: 22, width: 200),
    );
    const pair = Row(
      children: [
        Expanded(child: VmSkeleton(height: 110, radius: 14)),
        SizedBox(width: 12),
        Expanded(child: VmSkeleton(height: 110, radius: 14)),
      ],
    );
    final blocks = switch (shape) {
      VmLoadingShape.list => const [
        card,
        gap,
        card,
        gap,
        card,
        gap,
        card,
        gap,
        card,
      ],
      VmLoadingShape.detail => const [
        title,
        gap,
        VmSkeleton(height: 150, radius: 18),
        gap,
        line,
        gap,
        line,
        gap,
        line,
      ],
      VmLoadingShape.grid => const [pair, gap, pair, gap, pair],
      VmLoadingShape.profile => const [
        Center(child: VmSkeleton(height: 72, width: 72, radius: 36)),
        gap,
        Center(child: VmSkeleton(height: 18, width: 160)),
        SizedBox(height: 24),
        card,
        gap,
        card,
      ],
    };
    return Semantics(
      label: 'Loading',
      container: true,
      // A list, so a short box clips the shapes instead of overflowing.
      child: ListView(
        shrinkWrap: true,
        primary: false,
        physics: const NeverScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        children: blocks,
      ),
    );
  }
}

/// Three dots for work in progress. Shrinks to fit a small box.
class VmDots extends StatefulWidget {
  const VmDots({super.key, this.color});

  final Color? color;

  @override
  State<VmDots> createState() => _VmDotsState();
}

class _VmDotsState extends State<VmDots> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 900),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (VmMotion.reduced(context)) {
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  /// Each dot brightens a third of a turn after the one before.
  double _opacity(int dot) {
    if (!_c.isAnimating) return 0.7;
    final t = (_c.value - dot / 3) % 1;
    return 0.3 + 0.7 * (1 - (2 * t - 1).abs());
  }

  @override
  Widget build(BuildContext context) {
    final color =
        widget.color ??
        DefaultTextStyle.of(context).style.color ??
        VmColors.brand;
    return Semantics(
      label: 'Loading',
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: AnimatedBuilder(
          animation: _c,
          builder: (_, _) => Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (var i = 0; i < 3; i++)
                Container(
                  width: 6,
                  height: 6,
                  margin: const EdgeInsets.symmetric(horizontal: 2),
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: color.withValues(alpha: _opacity(i)),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A button label that turns into dots without changing the button's width.
class VmBusy extends StatelessWidget {
  const VmBusy({super.key, required this.busy, required this.child});

  final bool busy;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Stack(
      alignment: Alignment.center,
      children: [
        Visibility(
          visible: !busy,
          maintainSize: true,
          maintainAnimation: true,
          maintainState: true,
          child: child,
        ),
        if (busy) const Positioned.fill(child: Center(child: VmDots())),
      ],
    );
  }
}

/// Short fade for content that replaces a placeholder.
class VmFadeIn extends StatelessWidget {
  const VmFadeIn({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: VmMotion.reduced(context) ? Duration.zero : VmMotion.base,
      curve: VmMotion.curve,
      child: child,
      builder: (_, t, child) => Opacity(opacity: t, child: child),
    );
  }
}
