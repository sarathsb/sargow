import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme/app_theme.dart';

/// Motion tokens. One place so every screen moves the same way.
/// Rules: no bounce/overshoot (the picked tab's icon pop is the one exception),
/// exits shorter than enters, press = 0.96.
class VmMotion {
  static const fast = Duration(milliseconds: 120);
  static const base = Duration(milliseconds: 240);
  static const enter = Duration(milliseconds: 260);
  static const exit = Duration(milliseconds: 150);
  static const stagger = Duration(milliseconds: 40);
  static const curve = Cubic(0.2, 0.0, 0.0, 1.0);
  static const curveIn = Cubic(0.4, 0.0, 1.0, 1.0);

  static bool reduced(BuildContext context) =>
      MediaQuery.maybeOf(context)?.disableAnimations ?? false;
}

enum VmHaptic { none, selection, light, medium, success }

void vmHaptic(VmHaptic kind) {
  switch (kind) {
    case VmHaptic.none:
      return;
    case VmHaptic.selection:
      HapticFeedback.selectionClick();
    case VmHaptic.light:
      HapticFeedback.lightImpact();
    case VmHaptic.medium:
      HapticFeedback.mediumImpact();
    case VmHaptic.success:
      HapticFeedback.mediumImpact();
  }
}

/// Wraps any tappable surface: scales to 0.96 on press, interruptible,
/// optional haptic on tap. Hit area is whatever [child] gives (keep >= 44).
class VmPressable extends StatefulWidget {
  const VmPressable({
    super.key,
    required this.child,
    this.onTap,
    this.onLongPress,
    this.haptic = VmHaptic.none,
    this.scale = 0.96,
    this.behavior = HitTestBehavior.opaque,
  });

  final Widget child;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final VmHaptic haptic;
  final double scale;
  final HitTestBehavior behavior;

  @override
  State<VmPressable> createState() => _VmPressableState();
}

class _VmPressableState extends State<VmPressable> {
  bool _down = false;

  void _set(bool v) {
    if (widget.onTap == null && widget.onLongPress == null) return;
    if (_down != v) setState(() => _down = v);
  }

  @override
  Widget build(BuildContext context) {
    final reduced = VmMotion.reduced(context);
    return GestureDetector(
      behavior: widget.behavior,
      onTapDown: (_) => _set(true),
      onTapCancel: () => _set(false),
      onTapUp: (_) => _set(false),
      onTap: widget.onTap == null
          ? null
          : () {
              vmHaptic(widget.haptic);
              widget.onTap!();
            },
      onLongPress: widget.onLongPress,
      child: AnimatedScale(
        scale: _down && !reduced ? widget.scale : 1,
        duration: VmMotion.fast,
        curve: VmMotion.curve,
        child: widget.child,
      ),
    );
  }
}

/// Fade + 12px rise, once, on first build. Give each sibling a rising [index]
/// to get a ~70ms stagger. Skipped entirely when the OS asks for reduced motion.
class VmReveal extends StatefulWidget {
  const VmReveal({super.key, required this.child, this.index = 0, this.dy = 8});

  final Widget child;
  final int index;
  final double dy;

  @override
  State<VmReveal> createState() => _VmRevealState();
}

class _VmRevealState extends State<VmReveal>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: VmMotion.enter,
  );
  late final Animation<double> _t =
      CurvedAnimation(parent: _c, curve: VmMotion.curve);
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (VmMotion.reduced(context)) {
      _c.value = 1;
      return;
    }
    final delay = VmMotion.stagger * widget.index.clamp(0, 4);
    Future.delayed(delay, () {
      if (mounted) _c.forward();
    });
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _t,
      child: widget.child,
      builder: (context, child) => Opacity(
        opacity: _t.value,
        child: Transform.translate(
          offset: Offset(0, widget.dy * (1 - _t.value)),
          child: child,
        ),
      ),
    );
  }
}

/// Entrance for the first rows of a list. Later rows are plain, so scrolling
/// never replays an animation far down.
List<Widget> vmStagger(Iterable<Widget> rows) => [
  for (final (i, row) in rows.indexed)
    if (i < 6) VmReveal(index: i, child: row) else row,
];

/// iOS page slide on every platform; no movement under reduced motion.
const vmPageTransitions = <TargetPlatform, PageTransitionsBuilder>{
  TargetPlatform.android: _VmPageTransitions(),
  TargetPlatform.iOS: _VmPageTransitions(),
  TargetPlatform.windows: _VmPageTransitions(),
  TargetPlatform.macOS: _VmPageTransitions(),
  TargetPlatform.linux: _VmPageTransitions(),
};

class _VmPageTransitions extends PageTransitionsBuilder {
  const _VmPageTransitions();

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) => VmMotion.reduced(context)
      ? child
      : const CupertinoPageTransitionsBuilder().buildTransitions(
          route,
          context,
          animation,
          secondaryAnimation,
          child,
        );
}

/// Number that counts up to [value] once, tabular digits so width is stable.
class VmCountUp extends StatelessWidget {
  const VmCountUp({
    super.key,
    required this.value,
    this.style,
    this.suffix = '',
    this.duration = const Duration(milliseconds: 700),
  });

  final num value;
  final TextStyle? style;
  final String suffix;
  final Duration duration;

  @override
  Widget build(BuildContext context) {
    final base = (style ?? DefaultTextStyle.of(context).style).copyWith(
      fontFeatures: const [FontFeature.tabularFigures()],
    );
    if (VmMotion.reduced(context)) {
      return Text('${value.round()}$suffix', style: base);
    }
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: value.toDouble()),
      duration: duration,
      curve: VmMotion.curve,
      builder: (_, v, _) => Text('${v.round()}$suffix', style: base),
    );
  }
}

/// Placeholder block for loading states, with a light sweeping across it.
class VmSkeleton extends StatefulWidget {
  const VmSkeleton({super.key, this.height = 16, this.width, this.radius = 10});
  final double height;
  final double? width;
  final double radius;

  @override
  State<VmSkeleton> createState() => _VmSkeletonState();
}

class _VmSkeletonState extends State<VmSkeleton>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1200),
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

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _c,
      builder: (_, _) {
        // From fully off the left edge to fully off the right.
        final x = -3 + 6 * _c.value;
        return Container(
          height: widget.height,
          width: widget.width,
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment(x - 1, 0),
              end: Alignment(x + 1, 0),
              colors: [
                VmColors.skeleton,
                VmColors.skeletonShine,
                VmColors.skeleton,
              ],
            ),
            borderRadius: BorderRadius.circular(widget.radius),
          ),
        );
      },
    );
  }
}

/// Counts up values like "12" or "62%"; anything non-numeric is shown as is.
class VmStatValue extends StatelessWidget {
  const VmStatValue(this.value, {super.key, this.style});

  final String value;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    final match = RegExp(r'^(\d+)(%?)$').firstMatch(value);
    if (match == null) return Text(value, style: style);
    return VmCountUp(
      value: int.parse(match.group(1)!),
      suffix: match.group(2)!,
      style: style,
    );
  }
}
