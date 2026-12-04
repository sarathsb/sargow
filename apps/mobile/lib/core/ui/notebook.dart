// The "exam notebook" signature: a ruled page and a teacher's hand-drawn marks.
// Visual direction follows the unslop method by Damir Sokolovsky (CC BY 4.0).
import 'dart:ui' show PathMetric;

import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'motion.dart';

enum VmMark { tick, cross, circle, underline }

/// A mark drawn once, like a pen stroke. Static when motion is reduced.
class VmPenMark extends StatelessWidget {
  const VmPenMark(
    this.mark, {
    super.key,
    required this.color,
    this.width = 20,
    this.height = 20,
    this.stroke = 2.5,
    this.child,
  });

  final VmMark mark;
  final Color color;
  final double? width;
  final double? height;
  final double stroke;
  final Widget? child;

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: VmMotion.reduced(context)
          ? Duration.zero
          : const Duration(milliseconds: 420),
      curve: VmMotion.curve,
      child: child,
      builder: (_, t, child) => CustomPaint(
        foregroundPainter: _PenPainter(mark, color, stroke, t),
        child: SizedBox(width: width, height: height, child: child),
      ),
    );
  }
}

class _PenPainter extends CustomPainter {
  _PenPainter(this.mark, this.color, this.stroke, this.t);

  final VmMark mark;
  final Color color;
  final double stroke;
  final double t;

  @override
  void paint(Canvas canvas, Size s) {
    final w = s.width, h = s.height;
    final path = Path();
    switch (mark) {
      case VmMark.tick:
        path
          ..moveTo(w * .14, h * .56)
          ..quadraticBezierTo(w * .30, h * .66, w * .40, h * .80)
          ..quadraticBezierTo(w * .58, h * .42, w * .90, h * .18);
      case VmMark.cross:
        path
          ..moveTo(w * .22, h * .24)
          ..quadraticBezierTo(w * .52, h * .48, w * .78, h * .80)
          ..moveTo(w * .80, h * .22)
          ..quadraticBezierTo(w * .48, h * .54, w * .22, h * .78);
      case VmMark.circle:
        // An open, slightly lopsided loop, as drawn around marks.
        path
          ..moveTo(w * .62, h * .06)
          ..cubicTo(w * .08, h * -.02, w * -.04, h * .62, w * .30, h * .90)
          ..cubicTo(w * .66, h * 1.10, w * 1.06, h * .80, w * .96, h * .42)
          ..cubicTo(w * .90, h * .12, w * .62, h * .02, w * .36, h * .12);
      case VmMark.underline:
        path
          ..moveTo(0, h * .70)
          ..quadraticBezierTo(w * .35, h * .35, w * .68, h * .62)
          ..quadraticBezierTo(w * .86, h * .76, w, h * .46);
    }
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final metrics = path.computeMetrics().toList();
    var left = t * metrics.fold<double>(0, (sum, PathMetric m) => sum + m.length);
    for (final m in metrics) {
      if (left <= 0) break;
      canvas.drawPath(m.extractPath(0, left.clamp(0, m.length)), paint);
      left -= m.length;
    }
  }

  @override
  bool shouldRepaint(_PenPainter old) =>
      old.t != t || old.color != color || old.mark != mark;
}

/// A card ruled like a notebook page, with the red margin line.
class VmNotebookCard extends StatelessWidget {
  const VmNotebookCard({
    super.key,
    required this.child,
    this.onTap,
    this.spacing,
  });

  final Widget child;
  final VoidCallback? onTap;

  /// Height of one ruled line, for a page of running text; the child then
  /// starts on the first line.
  final double? spacing;

  @override
  Widget build(BuildContext context) {
    final page = Container(
      decoration: BoxDecoration(
        color: VmColors.card,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: VmColors.line),
        boxShadow: VmShadows.card,
      ),
      clipBehavior: Clip.antiAlias,
      child: CustomPaint(
        painter: _RulePainter(
          rule: VmColors.brand.withValues(alpha: 0.10),
          margin: VmColors.danger.withValues(alpha: 0.40),
          spacing: spacing ?? 28,
        ),
        child: Padding(
          padding: EdgeInsets.fromLTRB(44, spacing ?? 20, 20, spacing ?? 20),
          child: SizedBox(width: double.infinity, child: child),
        ),
      ),
    );
    if (onTap == null) return page;
    return VmPressable(
      onTap: onTap,
      haptic: VmHaptic.light,
      scale: 0.98,
      child: page,
    );
  }
}

class _RulePainter extends CustomPainter {
  _RulePainter({
    required this.rule,
    required this.margin,
    required this.spacing,
  });
  final double spacing;
  final Color rule;
  final Color margin;

  @override
  void paint(Canvas canvas, Size size) {
    final line = Paint()
      ..color = rule
      ..strokeWidth = 1;
    for (var y = spacing; y < size.height; y += spacing) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), line);
    }
    canvas.drawLine(
      const Offset(32, 0),
      Offset(32, size.height),
      Paint()
        ..color = margin
        ..strokeWidth = 1,
    );
  }

  @override
  bool shouldRepaint(_RulePainter old) =>
      old.rule != rule || old.margin != margin || old.spacing != spacing;
}
