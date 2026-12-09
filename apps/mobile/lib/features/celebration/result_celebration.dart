import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/ui/motion.dart';
import '../arcade/arcade_art.dart' show Mascot, Mood;
import '../partner/data/partner_api.dart';

/// Tests switch the pop-up off so a result screen can be checked on its own.
final celebrationsEnabledProvider = StateProvider<bool>((ref) => true);

enum Outcome { win, good, draw, lose }

/// How a quiz went, from the share of marks.
Outcome outcomeForFraction(double f) =>
    f >= 0.8 ? Outcome.win : (f >= 0.5 ? Outcome.good : Outcome.lose);

/// 0 to 3 stars from the share of marks.
int starsForFraction(double f) =>
    f >= 0.9 ? 3 : (f >= 0.6 ? 2 : (f >= 0.3 ? 1 : 0));

String outcomeTitle(AppStrings s, Outcome o) => switch (o) {
  Outcome.win => s.t('Amazing!', 'ഗംഭീരം!'),
  Outcome.good => s.t('Well done!', 'നന്നായി!'),
  Outcome.draw => s.t('So close!', 'തുല്യം!'),
  Outcome.lose => s.t('Keep going!', 'തുടരൂ!'),
};

/// What the partner says, in its own voice.
String partnerLine(AppStrings s, Outcome o, String name) => switch (o) {
  Outcome.win => s.t(
    '$name is jumping for joy! You did it.',
    '$name സന്തോഷത്തിൽ തുള്ളിച്ചാടുന്നു! നിങ്ങൾ നേടി.',
  ),
  Outcome.good => s.t(
    '$name is proud of you. A little more and it is perfect.',
    '$name-ന് നിങ്ങളെ ഓർത്ത് അഭിമാനം. കുറച്ചുകൂടി ആയാൽ പൂർണം.',
  ),
  Outcome.draw => s.t(
    '$name says: neck and neck. Try once more!',
    '$name പറയുന്നു: ഒപ്പത്തിനൊപ്പം. ഒന്നുകൂടി ശ്രമിക്കൂ!',
  ),
  Outcome.lose => s.t(
    '$name is with you. Every try makes you stronger.',
    '$name നിങ്ങളോടൊപ്പമുണ്ട്. ഓരോ ശ്രമവും നിങ്ങളെ ശക്തരാക്കും.',
  ),
};

/// Everything the celebration shows. Only [outcome] and [title] are needed.
class CelebrationSpec {
  const CelebrationSpec({
    required this.outcome,
    this.title,
    this.subtitle,
    this.scoreText,
    this.scoreFraction,
    this.stars,
    this.xp,
    this.primaryLabel,
    this.secondaryLabel,
  });

  final Outcome outcome;

  /// Defaults to [outcomeTitle].
  final String? title;
  final String? subtitle;

  /// Shown big inside the ring, counted up, e.g. "8 / 10" (digits count, the rest stays).
  final String? scoreText;
  final double? scoreFraction;

  /// 0 to 3; no stars row when null.
  final int? stars;
  final int? xp;
  final String? primaryLabel;
  final String? secondaryLabel;
}

/// What the learner chose to do next.
enum CelebrationChoice { primary, secondary }

/// Opens the full-screen celebration. Resolves when the learner taps a button.
Future<CelebrationChoice?> showResultCelebration(
  BuildContext context,
  CelebrationSpec spec,
) => showGeneralDialog<CelebrationChoice>(
  context: context,
  barrierDismissible: false,
  barrierLabel: 'result',
  barrierColor: Colors.black54,
  transitionDuration: VmMotion.reduced(context)
      ? Duration.zero
      : const Duration(milliseconds: 260),
  pageBuilder: (_, _, _) => ResultCelebration(spec: spec),
  transitionBuilder: (_, a, _, child) =>
      FadeTransition(opacity: a, child: child),
);

class ResultCelebration extends ConsumerStatefulWidget {
  const ResultCelebration({super.key, required this.spec});

  final CelebrationSpec spec;

  @override
  ConsumerState<ResultCelebration> createState() => _ResultCelebrationState();
}

class _ResultCelebrationState extends ConsumerState<ResultCelebration>
    with TickerProviderStateMixin {
  late final AnimationController _main = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 3600),
  );
  late final AnimationController _loop = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 12),
  );
  bool _started = false;
  final _hapticked = <int>{};

  CelebrationSpec get spec => widget.spec;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (VmMotion.reduced(context)) {
      _main.value = 1;
    } else {
      _main.forward();
      _loop.repeat();
    }
    vmHaptic(spec.outcome == Outcome.win ? VmHaptic.success : VmHaptic.medium);
  }

  @override
  void dispose() {
    _main.dispose();
    _loop.dispose();
    super.dispose();
  }

  double _at(double from, double to, [Curve curve = Curves.easeOutCubic]) =>
      curve.transform(((_main.value - from) / (to - from)).clamp(0.0, 1.0));

  List<Color> get _sky => switch (spec.outcome) {
    Outcome.win => const [Color(0xFF1255A5), Color(0xFF6A2FB3)],
    Outcome.good => const [Color(0xFF1255A5), Color(0xFF16BDE0)],
    Outcome.draw => const [Color(0xFF0F7C8C), Color(0xFF1255A5)],
    Outcome.lose => const [Color(0xFF2D3F63), Color(0xFF071B35)],
  };

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final partner = ref.watch(partnerProvider).asData?.value.partner;
    final kind = partner?.kind ?? PartnerKind.vezhu;
    final name = partner?.nickname ?? s.t('Your partner', 'നിങ്ങളുടെ പാർട്ണർ');
    final o = spec.outcome;
    final mood = switch (o) {
      Outcome.win || Outcome.good => Mood.happy,
      Outcome.draw => Mood.calm,
      Outcome.lose => Mood.sad,
    };

    return PopScope(
      canPop: false,
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: AnimatedBuilder(
          animation: Listenable.merge([_main, _loop]),
          builder: (context, _) {
            final enter = _at(0.0, 0.18);
            final mascotPop = _at(
              0.04,
              0.30,
              o == Outcome.lose ? Curves.easeOutCubic : Curves.elasticOut,
            );
            final titlePop = _at(0.20, 0.40, Curves.elasticOut);
            final ring = _at(0.30, 0.65);
            final bubble = _at(0.62, 0.78);
            final buttons = _at(0.80, 0.95);
            final spin = _loop.value * 2 * math.pi;
            // A sad partner sways its head; a happy one is bouncing in Mascot itself.
            final sway = o == Outcome.lose ? math.sin(spin * 6) * 0.05 : 0.0;
            return Container(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: _sky,
                ),
              ),
              child: Stack(
                children: [
                  if (o == Outcome.win || o == Outcome.good)
                    Positioned.fill(
                      child: CustomPaint(
                        painter: _RaysPainter(
                          spin,
                          enter * (o == Outcome.win ? 1 : 0.6),
                        ),
                      ),
                    ),
                  Positioned.fill(
                    child: IgnorePointer(
                      child: CustomPaint(
                        painter: _FallingPainter(
                          t: _main.value,
                          loop: _loop.value,
                          kind: o == Outcome.lose ? _Fall.rain : _Fall.confetti,
                          strength: o == Outcome.win
                              ? 1.0
                              : (o == Outcome.good
                                    ? 0.55
                                    : (o == Outcome.draw ? 0.0 : 0.7)),
                        ),
                      ),
                    ),
                  ),
                  SafeArea(
                    child: Center(
                      child: SingleChildScrollView(
                        padding: const EdgeInsets.fromLTRB(24, 16, 24, 24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Opacity(
                              opacity: enter,
                              child: Transform.scale(
                                scale: mascotPop.clamp(0.0, 1.3),
                                child: Transform.rotate(
                                  angle: sway,
                                  child: Stack(
                                    clipBehavior: Clip.none,
                                    alignment: Alignment.center,
                                    children: [
                                      Container(
                                        width: 210,
                                        height: 210,
                                        decoration: BoxDecoration(
                                          shape: BoxShape.circle,
                                          color: Colors.white.withValues(
                                            alpha: 0.14,
                                          ),
                                        ),
                                      ),
                                      Mascot(kind: kind, mood: mood, size: 170),
                                      if (o == Outcome.lose)
                                        Positioned(
                                          right: 22,
                                          top: 70,
                                          child: Opacity(
                                            opacity:
                                                0.5 +
                                                0.5 * math.sin(spin * 8).abs(),
                                            child: const Text(
                                              '💧',
                                              style: TextStyle(fontSize: 22),
                                            ),
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(height: 8),
                            Transform.scale(
                              scale: titlePop.clamp(0.0, 1.25),
                              child: Opacity(
                                opacity: _at(0.20, 0.30),
                                child: Text(
                                  spec.title ?? outcomeTitle(s, o),
                                  key: const Key('celebration-title'),
                                  textAlign: TextAlign.center,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 38,
                                    fontWeight: FontWeight.w800,
                                    height: 1.1,
                                  ),
                                ),
                              ),
                            ),
                            if (spec.subtitle != null) ...[
                              const SizedBox(height: 6),
                              Opacity(
                                opacity: _at(0.25, 0.4),
                                child: Text(
                                  spec.subtitle!,
                                  textAlign: TextAlign.center,
                                  style: const TextStyle(
                                    color: Colors.white70,
                                    fontSize: 15,
                                  ),
                                ),
                              ),
                            ],
                            if (spec.scoreText != null) ...[
                              const SizedBox(height: 18),
                              _ScoreRing(
                                text: spec.scoreText!,
                                fraction: (spec.scoreFraction ?? 1.0).clamp(
                                  0.0,
                                  1.0,
                                ),
                                progress: ring,
                                label: s.t('Score', 'സ്കോർ'),
                              ),
                            ],
                            if (spec.stars != null) ...[
                              const SizedBox(height: 14),
                              _Stars(
                                earned: spec.stars!.clamp(0, 3),
                                at: (i) => _at(
                                  0.55 + i * 0.07,
                                  0.68 + i * 0.07,
                                  Curves.elasticOut,
                                ),
                                onPop: (i) {
                                  if (_hapticked.add(i) && i < spec.stars!) {
                                    vmHaptic(VmHaptic.light);
                                  }
                                },
                              ),
                            ],
                            if (spec.xp != null && spec.xp! > 0) ...[
                              const SizedBox(height: 12),
                              Transform.translate(
                                offset: Offset(0, 16 * (1 - bubble)),
                                child: Opacity(
                                  opacity: bubble,
                                  child: Container(
                                    key: const Key('celebration-xp'),
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 16,
                                      vertical: 6,
                                    ),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFFFFC93C),
                                      borderRadius: BorderRadius.circular(20),
                                    ),
                                    child: Text(
                                      '+${spec.xp} XP',
                                      style: const TextStyle(
                                        color: Color(0xFF071B35),
                                        fontWeight: FontWeight.w800,
                                        fontSize: 16,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ],
                            const SizedBox(height: 14),
                            Opacity(
                              opacity: bubble,
                              child: Transform.translate(
                                offset: Offset(0, 12 * (1 - bubble)),
                                child: Container(
                                  constraints: const BoxConstraints(
                                    maxWidth: 320,
                                  ),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 16,
                                    vertical: 10,
                                  ),
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(18),
                                  ),
                                  child: Text(
                                    partnerLine(s, o, name),
                                    key: const Key('celebration-line'),
                                    textAlign: TextAlign.center,
                                    style: const TextStyle(
                                      fontSize: 14.5,
                                      color: Color(0xFF071B35),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(height: 20),
                            Opacity(
                              opacity: buttons,
                              child: Transform.translate(
                                offset: Offset(0, 14 * (1 - buttons)),
                                child: Column(
                                  children: [
                                    SizedBox(
                                      width: 260,
                                      child: FilledButton(
                                        key: const Key('celebration-primary'),
                                        style: FilledButton.styleFrom(
                                          backgroundColor: Colors.white,
                                          foregroundColor: const Color(
                                            0xFF071B35,
                                          ),
                                          padding: const EdgeInsets.symmetric(
                                            vertical: 14,
                                          ),
                                        ),
                                        onPressed: () => Navigator.of(
                                          context,
                                        ).pop(CelebrationChoice.primary),
                                        child: Text(
                                          spec.primaryLabel ??
                                              s.t('Continue', 'തുടരുക'),
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ),
                                    ),
                                    if (spec.secondaryLabel != null)
                                      TextButton(
                                        key: const Key('celebration-secondary'),
                                        onPressed: () => Navigator.of(
                                          context,
                                        ).pop(CelebrationChoice.secondary),
                                        child: Text(
                                          spec.secondaryLabel!,
                                          style: const TextStyle(
                                            color: Colors.white,
                                          ),
                                        ),
                                      ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}

/// A ring that fills while the score counts up. Digits count; the rest of the text stays.
class _ScoreRing extends StatelessWidget {
  const _ScoreRing({
    required this.text,
    required this.fraction,
    required this.progress,
    required this.label,
  });

  final String text;
  final double fraction;
  final double progress;
  final String label;

  @override
  Widget build(BuildContext context) => SizedBox(
    width: 150,
    height: 150,
    child: CustomPaint(
      painter: _RingPainter(fraction * progress),
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              countedText(text, progress),
              key: const Key('celebration-score'),
              style: const TextStyle(
                color: Colors.white,
                fontSize: 32,
                fontWeight: FontWeight.w800,
                fontFeatures: [FontFeature.tabularFigures()],
              ),
            ),
            Text(label, style: const TextStyle(color: Colors.white70)),
          ],
        ),
      ),
    ),
  );
}

/// "8 / 10" at progress 0.5 reads "4 / 10": only the first number counts up.
String countedText(String text, double progress) {
  final m = RegExp(r'\d+').firstMatch(text);
  if (m == null) return text;
  final target = int.parse(m.group(0)!);
  final now = (target * progress.clamp(0.0, 1.0)).round();
  return text.replaceRange(m.start, m.end, '$now');
}

class _RingPainter extends CustomPainter {
  _RingPainter(this.fraction);
  final double fraction;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final r = rect.deflate(8);
    canvas.drawArc(
      r,
      0,
      math.pi * 2,
      false,
      Paint()
        ..color = Colors.white24
        ..style = PaintingStyle.stroke
        ..strokeWidth = 12,
    );
    canvas.drawArc(
      r,
      -math.pi / 2,
      math.pi * 2 * fraction,
      false,
      Paint()
        ..color = const Color(0xFFFFC93C)
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeWidth = 12,
    );
  }

  @override
  bool shouldRepaint(_RingPainter old) => old.fraction != fraction;
}

class _Stars extends StatelessWidget {
  const _Stars({required this.earned, required this.at, required this.onPop});

  final int earned;
  final double Function(int) at;
  final void Function(int) onPop;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      for (var i = 0; i < 3; i++)
        Builder(
          builder: (context) {
            final t = at(i);
            if (t > 0.05) onPop(i);
            final on = i < earned;
            return Transform.scale(
              scale: (0.2 + 0.8 * t).clamp(0.0, 1.35),
              child: Transform.rotate(
                angle: (1 - t.clamp(0.0, 1.0)) * -0.6,
                child: Icon(
                  on ? Icons.star_rounded : Icons.star_outline_rounded,
                  key: Key(on ? 'star-on-$i' : 'star-off-$i'),
                  size: i == 1 ? 64 : 52,
                  color: on ? const Color(0xFFFFC93C) : Colors.white38,
                ),
              ),
            );
          },
        ),
    ],
  );
}

/// Slow turning light rays behind a happy partner.
class _RaysPainter extends CustomPainter {
  _RaysPainter(this.spin, this.strength);
  final double spin;
  final double strength;

  @override
  void paint(Canvas canvas, Size size) {
    final c = Offset(size.width / 2, size.height * 0.30);
    final len = size.longestSide;
    final paint = Paint()
      ..color = Colors.white.withValues(alpha: 0.10 * strength);
    for (var i = 0; i < 12; i++) {
      final a = spin + i * math.pi / 6;
      final path = Path()
        ..moveTo(c.dx, c.dy)
        ..lineTo(c.dx + math.cos(a) * len, c.dy + math.sin(a) * len)
        ..lineTo(
          c.dx + math.cos(a + math.pi / 18) * len,
          c.dy + math.sin(a + math.pi / 18) * len,
        )
        ..close();
      canvas.drawPath(path, paint);
    }
  }

  @override
  bool shouldRepaint(_RaysPainter old) =>
      old.spin != spin || old.strength != strength;
}

enum _Fall { confetti, rain }

/// Confetti pieces drifting down (a win) or soft rain (a loss). Deterministic, so a frame is repeatable.
class _FallingPainter extends CustomPainter {
  _FallingPainter({
    required this.t,
    required this.loop,
    required this.kind,
    required this.strength,
  });

  final double t;
  final double loop;
  final _Fall kind;
  final double strength;

  static const _colors = [
    Color(0xFFFFC93C),
    Color(0xFFFF6B5B),
    Color(0xFF16BDE0),
    Color(0xFF9BD770),
    Color(0xFFB06BE0),
    Colors.white,
  ];

  @override
  void paint(Canvas canvas, Size size) {
    if (strength <= 0) return;
    final rnd = math.Random(11);
    final count = (kind == _Fall.confetti ? 90 : 36) * strength;
    // Confetti is a burst that thins out after about 2.5 s of the 3.6 s run.
    final life = kind == _Fall.confetti
        ? (1 - ((t - 0.7) / 0.3).clamp(0.0, 1.0))
        : 1.0;
    for (var i = 0; i < count.round(); i++) {
      final x0 = rnd.nextDouble();
      final speed = 0.5 + rnd.nextDouble() * 0.9;
      final phase = rnd.nextDouble();
      final sway = rnd.nextDouble() * 24;
      final color = _colors[i % _colors.length];
      // y cycles from above the screen to below it.
      final y =
          ((t * 3.2 * speed + phase + loop * (kind == _Fall.rain ? 12 : 0)) %
                  1.2 -
              0.1) *
          size.height;
      final x = x0 * size.width + math.sin((t + phase) * 9 + i) * sway;
      if (kind == _Fall.confetti) {
        canvas.save();
        canvas.translate(x, y);
        canvas.rotate((t * 10 + i) % (math.pi * 2));
        canvas.scale(
          1,
          math.cos((t * 14 + i) % (math.pi * 2)).abs().clamp(0.2, 1.0),
        );
        canvas.drawRect(
          const Rect.fromLTWH(-5, -3, 10, 6),
          Paint()..color = color.withValues(alpha: life),
        );
        canvas.restore();
      } else {
        canvas.drawLine(
          Offset(x, y),
          Offset(x - 2, y + 14),
          Paint()
            ..color = Colors.white.withValues(alpha: 0.25)
            ..strokeWidth = 1.6
            ..strokeCap = StrokeCap.round,
        );
      }
    }
  }

  @override
  bool shouldRepaint(_FallingPainter old) => old.t != t || old.loop != loop;
}

/// Shows the celebration once, right after [child] first appears, then calls
/// [onChoice] with what the learner tapped. [child] stays underneath.
class CelebrateOnce extends ConsumerStatefulWidget {
  const CelebrateOnce({
    super.key,
    required this.spec,
    required this.child,
    this.onChoice,
  });

  final CelebrationSpec spec;
  final Widget child;
  final void Function(CelebrationChoice?)? onChoice;

  @override
  ConsumerState<CelebrateOnce> createState() => _CelebrateOnceState();
}

class _CelebrateOnceState extends ConsumerState<CelebrateOnce> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted || !ref.read(celebrationsEnabledProvider)) return;
      final choice = await showResultCelebration(context, widget.spec);
      if (mounted) widget.onChoice?.call(choice);
    });
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
