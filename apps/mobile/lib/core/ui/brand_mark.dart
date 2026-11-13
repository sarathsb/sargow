import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

/// Sargow mark: two learners rising from an open book under a star.
/// Same shapes as the admin `BrandMark.tsx` (64×64 design grid).
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 40, this.onDark = false});

  final double size;

  /// Draws the book in white for navy backgrounds.
  final bool onDark;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Sargow',
      image: true,
      child: SizedBox.square(
        dimension: size,
        child: CustomPaint(painter: _BrandMarkPainter(onDark: onDark)),
      ),
    );
  }
}

class _BrandMarkPainter extends CustomPainter {
  _BrandMarkPainter({required this.onDark});

  final bool onDark;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 64, size.height / 64);
    const bounds = Rect.fromLTWH(0, 0, 64, 64);

    final purple = Paint()
      ..shader = const LinearGradient(
        colors: [Color(0xFF8B4FD8), VmColors.purple],
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
      ).createShader(bounds);
    final blue = Paint()
      ..shader = const LinearGradient(
        colors: [VmColors.cyan, VmColors.royal],
        begin: Alignment.topRight,
        end: Alignment.bottomLeft,
      ).createShader(bounds);

    final star = Path()
      ..moveTo(32, 2.5)
      ..lineTo(34.3, 9.7)
      ..lineTo(41.5, 12)
      ..lineTo(34.3, 14.3)
      ..lineTo(32, 21.5)
      ..lineTo(29.7, 14.3)
      ..lineTo(22.5, 12)
      ..lineTo(29.7, 9.7)
      ..close();
    canvas.drawPath(star, Paint()..color = VmColors.cyan);

    Path figure(bool left) {
      double x(double v) => left ? v : 64 - v;
      return Path()
        ..moveTo(x(9), 22)
        ..cubicTo(x(14), 29, x(20), 32, x(25.5), 33.5)
        ..cubicTo(x(27.3), 38.5, x(27.7), 43.1, x(28.7), 48.5)
        ..cubicTo(x(22), 44.5, x(16), 38.5, x(13.5), 32)
        ..cubicTo(x(12), 28.5, x(10.5), 25.5, x(9), 22)
        ..close();
    }

    canvas.drawCircle(const Offset(23, 27), 4.2, purple);
    canvas.drawPath(figure(true), purple);
    canvas.drawCircle(const Offset(41, 27), 4.2, blue);
    canvas.drawPath(figure(false), blue);

    final page = Path()
      ..moveTo(7, 50.5)
      ..cubicTo(16.5, 46.9, 25, 47.9, 32, 54)
      ..cubicTo(39, 47.9, 47.5, 46.9, 57, 50.5);
    canvas.drawPath(
      page,
      Paint()
        ..color = onDark ? Colors.white : VmColors.navy
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3
        ..strokeCap = StrokeCap.round,
    );
    final base = Path()
      ..moveTo(12, 57)
      ..cubicTo(19.2, 54.4, 26, 55.2, 32, 59.4)
      ..cubicTo(38, 55.2, 44.8, 54.4, 52, 57);
    canvas.drawPath(
      base,
      blue
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.6
        ..strokeCap = StrokeCap.round,
    );
  }

  @override
  bool shouldRepaint(_BrandMarkPainter old) => old.onDark != onDark;
}
