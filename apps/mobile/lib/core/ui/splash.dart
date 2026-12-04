import 'package:flutter/material.dart';

import '../i18n/app_strings.dart';
import '../theme/app_theme.dart';
import 'brand_mark.dart';
import 'loading.dart';
import 'motion.dart';

/// Opening screen: the mark settles in, then the name and the tagline rise.
/// Drawn in code, so it starts with the first frame.
class VmSplash extends StatefulWidget {
  const VmSplash({
    super.key,
    required this.tagline,
    this.onDone,
    this.animate = true,
    this.busy = false,
  });

  final String tagline;

  /// Called once, when the intro has played (at once under reduced motion).
  final VoidCallback? onDone;

  /// False shows the finished picture, for waiting after the intro.
  final bool animate;

  /// Shows moving dots: the app is still getting ready.
  final bool busy;

  static const duration = Duration(milliseconds: 2000);

  @override
  State<VmSplash> createState() => _VmSplashState();
}

class _VmSplashState extends State<VmSplash>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: VmSplash.duration,
  );
  bool _started = false;

  late final _mark = _part(0.0, 0.45);
  late final _name = _part(0.3, 0.65);
  late final _tagline = _part(0.5, 0.85);

  Animation<double> _part(double from, double to) => CurvedAnimation(
    parent: _c,
    curve: Interval(from, to, curve: VmMotion.curve),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (!widget.animate || VmMotion.reduced(context)) {
      _c.value = 1;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) widget.onDone?.call();
      });
      return;
    }
    _c.forward().whenComplete(() {
      if (mounted) widget.onDone?.call();
    });
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  Widget _rise(Animation<double> t, Widget child) => FadeTransition(
    opacity: t,
    child: SlideTransition(
      position: Tween(begin: const Offset(0, 0.4), end: Offset.zero).animate(t),
      child: child,
    ),
  );

  @override
  Widget build(BuildContext context) {
    return Material(
      color: VmColors.navy,
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              FadeTransition(
                opacity: _mark,
                child: ScaleTransition(
                  scale: Tween(begin: 0.7, end: 1.0).animate(_mark),
                  child: const BrandMark(size: 112, onDark: true),
                ),
              ),
              const SizedBox(height: 20),
              _rise(
                _name,
                const Text(
                  AppStrings.appName,
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: 32,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(height: 8),
              _rise(
                _tagline,
                Text(
                  widget.tagline,
                  textAlign: TextAlign.center,
                  style: TextStyle(color: VmColors.cyan, fontSize: 15),
                ),
              ),
              const SizedBox(height: 28),
              SizedBox.square(
                dimension: 40,
                child: widget.busy
                    ? VmDots(color: VmColors.cyan)
                    : null,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
