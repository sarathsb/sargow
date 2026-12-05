/// Cartoon art for the games, drawn in code: no image files to download,
/// sharp on every screen.
library;

import 'dart:math';

import 'package:flutter/material.dart';

import '../partner/data/partner_api.dart' show PartnerKind;

const _ink = Color(0xFF1C2233);
const _water = Color(0xFF4FC3F7);
const _waterDeep = Color(0xFF29A9E0);
const _grass = Color(0xFF9BD770);
const _grassDark = Color(0xFF7CC254);
const _wood = Color(0xFF8D5A34);
const _sun = Color(0xFFFFC93C);
const _coral = Color(0xFFFF6B5B);
const _leaf = Color(0xFF2E9E5B);

Paint _fill(Color color) => Paint()..color = color;

Paint _line(Color color, double width) => Paint()
  ..color = color
  ..style = PaintingStyle.stroke
  ..strokeWidth = width
  ..strokeCap = StrokeCap.round;

/// Repeats from 0 to 1. Stays at 0 when the phone asks for less motion.
class Looping extends StatefulWidget {
  const Looping({
    super.key,
    required this.builder,
    this.period = const Duration(seconds: 2),
  });

  final Widget Function(double t) builder;
  final Duration period;

  @override
  State<Looping> createState() => _LoopingState();
}

class _LoopingState extends State<Looping> with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(
    vsync: this,
    duration: widget.period,
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.of(context).disableAnimations) {
      _controller
        ..stop()
        ..value = 0;
    } else if (!_controller.isAnimating) {
      _controller.repeat();
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _controller,
    builder: (context, _) => widget.builder(_controller.value),
  );
}

enum Mood { calm, happy, sad }

/// The study partner as a cartoon, drawn in a 100 × 100 box.
void paintPartner(
  Canvas canvas,
  Size size,
  PartnerKind kind, {
  Mood mood = Mood.calm,
  bool blink = false,
}) {
  canvas.save();
  canvas.scale(size.width / 100, size.height / 100);

  void oval(double x, double y, double w, double h, Color color) =>
      canvas.drawOval(
        Rect.fromCenter(center: Offset(x, y), width: w, height: h),
        _fill(color),
      );
  void shape(List<double> p, Color color) {
    final path = Path()..moveTo(p[0], p[1]);
    for (var i = 2; i < p.length; i += 2) {
      path.lineTo(p[i], p[i + 1]);
    }
    canvas.drawPath(path..close(), _fill(color));
    canvas.drawPath(path, _line(_ink, 2));
  }

  // Shadow.
  oval(50, 94, 52, 8, const Color(0x33000000));
  // Feet.
  canvas.drawLine(const Offset(40, 80), const Offset(36, 92), _line(_ink, 4));
  canvas.drawLine(const Offset(60, 80), const Offset(64, 92), _line(_ink, 4));

  var face = const Offset(50, 48);
  switch (kind) {
    case PartnerKind.vezhu:
      oval(50, 55, 64, 64, _ink);
      oval(50, 64, 42, 40, Colors.white);
      oval(18, 56, 18, 32, const Color(0xFF2D3652));
      oval(82, 56, 18, 32, const Color(0xFF2D3652));
      // The hornbill's casque and beak.
      shape([32, 26, 50, 4, 82, 14, 62, 28], _sun);
      shape([40, 52, 60, 52, 86, 66, 52, 68], const Color(0xFFFF9F1C));
      face = const Offset(48, 40);
      oval(face.dx - 10, face.dy, 18, 18, Colors.white);
      oval(face.dx + 12, face.dy, 18, 18, Colors.white);
    case PartnerKind.pencho:
      shape([30, 24, 50, 2, 70, 24], const Color(0xFFF2C99B));
      shape([43, 10, 50, 2, 57, 10], _ink);
      shape([30, 24, 70, 24, 70, 74, 30, 74], _sun);
      shape([30, 74, 70, 74, 70, 84, 30, 84], _coral);
    case PartnerKind.deepu:
      shape([50, 4, 66, 30, 50, 40, 34, 30], const Color(0xFFFF9F1C));
      oval(50, 28, 12, 18, _sun);
      shape([16, 42, 84, 42, 70, 78, 30, 78], const Color(0xFFC9772E));
      shape([34, 78, 66, 78, 74, 86, 26, 86], const Color(0xFFA55C1E));
      face = const Offset(50, 56);
    case PartnerKind.kiran:
      shape([50, 4, 86, 44, 50, 86, 14, 44], _coral);
      shape([50, 4, 86, 44, 50, 44], _sun);
      shape([50, 44, 50, 86, 14, 44], _sun);
      face = const Offset(50, 42);
  }

  // Face, shared by all four.
  for (final dx in [-11.0, 11.0]) {
    final eye = face.translate(dx, 0);
    if (blink || mood == Mood.happy) {
      canvas.drawArc(
        Rect.fromCenter(center: eye, width: 11, height: 9),
        pi,
        pi,
        false,
        _line(_ink, 3),
      );
    } else {
      oval(eye.dx, eye.dy, 10, 12, _ink);
      oval(eye.dx + 2, eye.dy - 2, 4, 4, Colors.white);
    }
  }
  oval(face.dx - 19, face.dy + 10, 9, 6, const Color(0x99FF8FA3));
  oval(face.dx + 19, face.dy + 10, 9, 6, const Color(0x99FF8FA3));
  if (kind != PartnerKind.vezhu) {
    final mouth = Rect.fromCenter(
      center: face.translate(0, mood == Mood.sad ? 18 : 10),
      width: 16,
      height: 12,
    );
    canvas.drawArc(mouth, mood == Mood.sad ? pi : 0, pi, false, _line(_ink, 3));
  }
  canvas.restore();
}

/// A partner that bobs and blinks, and jumps when happy.
class Mascot extends StatelessWidget {
  const Mascot({
    super.key,
    this.kind = PartnerKind.vezhu,
    this.mood = Mood.calm,
    this.size = 96,
  });

  final PartnerKind kind;
  final Mood mood;
  final double size;

  @override
  Widget build(BuildContext context) => RepaintBoundary(
    child: Looping(
      builder: (t) {
        final wave = sin(t * 2 * pi);
        final lift = mood == Mood.happy
            ? -sin(t * 2 * pi).abs() * size * 0.12
            : wave * size * 0.03;
        return Transform.translate(
          offset: Offset(0, lift),
          child: CustomPaint(
            size: Size.square(size),
            painter: _MascotPainter(kind, mood, t > 0.92),
          ),
        );
      },
    ),
  );
}

class _MascotPainter extends CustomPainter {
  _MascotPainter(this.kind, this.mood, this.blink);

  final PartnerKind kind;
  final Mood mood;
  final bool blink;

  @override
  void paint(Canvas canvas, Size size) =>
      paintPartner(canvas, size, kind, mood: mood, blink: blink);

  @override
  bool shouldRepaint(_MascotPainter old) =>
      old.kind != kind || old.mood != mood || old.blink != blink;
}

void _palm(Canvas canvas, Offset foot, double s, double sway) {
  final top = foot.translate(s * 0.12 + sway, -s * 0.6);
  canvas.drawPath(
    Path()
      ..moveTo(foot.dx, foot.dy)
      ..quadraticBezierTo(
        foot.dx - s * 0.05,
        foot.dy - s * 0.3,
        top.dx,
        top.dy,
      ),
    _line(_wood, s * 0.09),
  );
  for (final angle in [-2.9, -2.2, -1.2, -0.3, 0.5]) {
    final tip = top + Offset(cos(angle), sin(angle) * 0.7) * (s * 0.34);
    canvas.drawPath(
      Path()
        ..moveTo(top.dx, top.dy)
        ..quadraticBezierTo(
          (top.dx + tip.dx) / 2,
          min(top.dy, tip.dy) - s * 0.14,
          tip.dx,
          tip.dy,
        ),
      _line(_leaf, s * 0.08),
    );
  }
}

void _waves(Canvas canvas, Rect area, double t) {
  final step = area.height / 3;
  canvas.save();
  canvas.clipRect(area);
  for (var row = 0; row < 3; row++) {
    final y = area.top + step * (row + 0.5);
    final shift = ((t + row * 0.33) % 1) * 24;
    for (var x = area.left - 24 + shift; x < area.right; x += 24) {
      canvas.drawArc(
        Rect.fromLTWH(x, y, 12, 6),
        pi,
        pi,
        false,
        _line(const Color(0xAAFFFFFF), 2),
      );
    }
  }
  canvas.restore();
}

/// The map: water, grass, palms and the nest.
class MapPainter extends CustomPainter {
  MapPainter(this.rows, this.t);

  final List<String> rows;
  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    final cell = size.width / rows.first.length;
    for (var y = 0; y < rows.length; y++) {
      for (var x = 0; x < rows[y].length; x++) {
        final box = Rect.fromLTWH(x * cell, y * cell, cell, cell);
        final mark = rows[y][x];
        if (mark == '~') {
          canvas.drawRect(box, _fill((x + y).isEven ? _water : _waterDeep));
          _waves(canvas, box, t);
          continue;
        }
        canvas.drawRect(box, _fill(_water));
        canvas.drawRRect(
          RRect.fromRectAndRadius(box.deflate(1.5), Radius.circular(cell / 6)),
          _fill((x + y).isEven ? _grass : _grassDark),
        );
        // Tufts, and a flower on some squares.
        final seed = x * 7 + y * 13;
        final at = box.topLeft + Offset(cell * 0.2, cell * 0.78);
        for (final dx in [0.0, 4.0, 8.0]) {
          canvas.drawLine(
            at.translate(dx, 0),
            at.translate(dx + (dx - 4) / 3, -6),
            _line(_leaf, 1.5),
          );
        }
        if (seed % 3 == 0) {
          final f = box.topLeft + Offset(cell * 0.78, cell * 0.24);
          canvas.drawCircle(f, 4, _fill(seed.isEven ? Colors.white : _coral));
          canvas.drawCircle(f, 1.6, _fill(_sun));
        }
        if (mark == '.' && seed % 5 == 1) {
          _palm(
            canvas,
            box.bottomRight.translate(-cell * 0.28, -cell * 0.12),
            cell * 0.7,
            sin(t * 2 * pi + seed) * 1.5,
          );
        }
        if (mark == 'N') {
          final c = box.center.translate(0, cell * 0.14);
          canvas.drawOval(
            Rect.fromCenter(center: c, width: cell * 0.78, height: cell * 0.4),
            _fill(_wood),
          );
          for (var i = 0; i < 6; i++) {
            canvas.drawLine(
              c.translate(-cell * 0.36 + i * cell * 0.12, -2),
              c.translate(-cell * 0.2 + i * cell * 0.12, cell * 0.14),
              _line(const Color(0xFFD9A066), 2),
            );
          }
          for (final dx in [-0.14, 0.04, 0.18]) {
            canvas.drawOval(
              Rect.fromCenter(
                center: c.translate(cell * dx, -cell * 0.12),
                width: cell * 0.17,
                height: cell * 0.22,
              ),
              _fill(Colors.white),
            );
          }
        }
      }
    }
  }

  @override
  bool shouldRepaint(MapPainter old) => old.t != t || old.rows != rows;
}

/// The arrow showing which way the partner faces. Points east when unrotated.
class FacingPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final path = Path()
      ..moveTo(size.width, size.height / 2)
      ..lineTo(size.width * 0.8, size.height * 0.34)
      ..lineTo(size.width * 0.8, size.height * 0.66)
      ..close();
    canvas.drawPath(path, _fill(_coral));
    canvas.drawPath(path, _line(Colors.white, 1.5));
  }

  @override
  bool shouldRepaint(FacingPainter old) => false;
}

/// A snake boat with its rowers. [x] is the left end, [y] the waterline.
void _vallam(
  Canvas canvas,
  double x,
  double y,
  double length,
  Color shirt,
  double stroke,
) {
  final hull = Path()
    ..moveTo(x, y - 8)
    ..quadraticBezierTo(x + length * 0.5, y + 20, x + length * 0.86, y)
    // The tall curved stern of a chundan vallam.
    ..quadraticBezierTo(x + length * 1.02, y - 10, x + length, y - 34)
    ..quadraticBezierTo(x + length * 0.94, y - 14, x + length * 0.8, y - 8)
    ..close();
  for (var i = 0; i < 4; i++) {
    final seat = Offset(x + length * (0.18 + i * 0.17), y - 12);
    final swing = sin((stroke + i * 0.05) * 2 * pi) * 9;
    canvas.drawLine(
      seat.translate(0, 2),
      seat.translate(-swing, 24),
      _line(_wood, 3),
    );
    canvas.drawOval(
      Rect.fromCenter(center: seat.translate(-swing, 25), width: 7, height: 10),
      _fill(_wood),
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(center: seat.translate(0, 1), width: 10, height: 14),
        const Radius.circular(5),
      ),
      _fill(shirt),
    );
    canvas.drawCircle(
      seat.translate(swing / 5, -10),
      5.5,
      _fill(const Color(0xFFC68642)),
    );
  }
  canvas.drawPath(hull, _fill(_wood));
  canvas.drawPath(hull, _line(_ink, 2));
  canvas.drawLine(
    Offset(x + length * 0.14, y),
    Offset(x + length * 0.76, y),
    _line(_sun, 3),
  );
  // Decorated umbrella at the stern.
  final pole = Offset(x + length * 0.84, y - 8);
  canvas.drawLine(pole, pole.translate(0, -26), _line(_ink, 1.5));
  canvas.drawArc(
    Rect.fromCenter(center: pole.translate(0, -24), width: 24, height: 18),
    pi,
    pi,
    true,
    _fill(shirt),
  );
}

/// The river with both boats. [mine] and [rival] run from 0 to 1.
class RacePainter extends CustomPainter {
  RacePainter({
    required this.mine,
    required this.rival,
    required this.t,
    required this.rowing,
  });

  final double mine;
  final double rival;
  final double t;
  final bool rowing;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    canvas.save();
    canvas.clipRRect(
      RRect.fromRectAndRadius(Offset.zero & size, const Radius.circular(16)),
    );
    canvas.drawRect(Offset.zero & size, _fill(const Color(0xFFBDEBFF)));
    canvas.drawCircle(Offset(w * 0.12, h * 0.12), 14, _fill(_sun));
    canvas.drawRect(Rect.fromLTRB(0, h * 0.28, w, h * 0.36), _fill(_grass));
    for (var i = 0; i < 6; i++) {
      _palm(
        canvas,
        Offset(w * (0.06 + i * 0.18), h * 0.32),
        h * 0.2,
        sin(t * 2 * pi + i) * 2,
      );
    }
    final river = Rect.fromLTRB(0, h * 0.34, w, h);
    canvas.drawRect(river, _fill(_water));
    _waves(canvas, river, t);

    // Finish line.
    final finish = w - 16;
    for (var i = 0; i * 8 < river.height; i++) {
      canvas.drawRect(
        Rect.fromLTWH(finish + (i.isEven ? 0 : 6), river.top + i * 8, 6, 8),
        _fill(Colors.white),
      );
    }
    final length = w * 0.34;
    final run = finish - length;
    final stroke = rowing ? (t * 2) % 1 : 0.0;
    final bob = sin(t * 2 * pi) * 2;
    _vallam(canvas, rival * run, h * 0.55 - bob, length, _coral, stroke);
    _vallam(
      canvas,
      mine * run,
      h * 0.84 + bob,
      length,
      const Color(0xFF1255A5),
      stroke + 0.2,
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(RacePainter old) =>
      old.t != t || old.mine != mine || old.rival != rival;
}

/// One burst of confetti.
class Confetti extends StatelessWidget {
  const Confetti({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(begin: 0, end: 1),
    duration: MediaQuery.of(context).disableAnimations
        ? Duration.zero
        : const Duration(milliseconds: 1400),
    builder: (context, t, child) =>
        CustomPaint(foregroundPainter: _ConfettiPainter(t), child: child),
    child: child,
  );
}

class _ConfettiPainter extends CustomPainter {
  _ConfettiPainter(this.t);

  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    if (t >= 1) return;
    final random = Random(7);
    const colors = [_coral, _sun, _leaf, _waterDeep, Color(0xFFB06BE0)];
    for (var i = 0; i < 60; i++) {
      final angle = random.nextDouble() * 2 * pi;
      final speed = 40 + random.nextDouble() * 140;
      final at =
          size.center(Offset.zero) +
          Offset(cos(angle), sin(angle)) * (speed * t) +
          Offset(0, 160 * t * t);
      canvas.save();
      canvas.translate(at.dx, at.dy);
      canvas.rotate(angle + t * 8);
      canvas.drawRect(
        const Rect.fromLTWH(-4, -2, 8, 5),
        _fill(colors[i % colors.length].withValues(alpha: 1 - t * t)),
      );
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_ConfettiPainter old) => old.t != t;
}
