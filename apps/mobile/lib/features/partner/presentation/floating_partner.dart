import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/motion.dart';
import '../data/partner_api.dart';

/// Hidden for the rest of this app session when the learner taps "Hide".
final floatingPartnerHiddenProvider = StateProvider<bool>((ref) => false);

/// What the partner says when tapped. Picked from the streak and shields, so it is
/// always true to what the learner has done.
String partnerSpeech(AppStrings s, PartnerData d) {
  final name = d.partner?.nickname ?? '';
  if (d.streak <= 0) {
    return s.t(
      'Hi! I am $name. Let us start a streak today.',
      'ഹായ്! ഞാൻ $name. ഇന്ന് നമുക്ക് ഒരു സ്ട്രീക്ക് തുടങ്ങാം.',
    );
  }
  if (d.shields > 0 && d.streak % d.shieldEveryDays == 0) {
    return s.t(
      '${d.streak} days in a row! You earned a shield.',
      'തുടർച്ചയായി ${d.streak} ദിവസം! നിങ്ങൾക്ക് ഒരു ഷീൽഡ് കിട്ടി.',
    );
  }
  final next = d.partner?.nextStageAt;
  if (next != null && next > d.streak) {
    final left = next - d.streak;
    return s.t(
      '${d.streak}-day streak. $left more and I grow!',
      '${d.streak} ദിവസത്തെ സ്ട്രീക്ക്. $left ദിവസം കൂടി, ഞാൻ വളരും!',
    );
  }
  return s.t(
    '${d.streak}-day streak. Keep it going!',
    '${d.streak} ദിവസത്തെ സ്ട്രീക്ക്. തുടരൂ!',
  );
}

/// Which screen edge a dropped buddy settles on.
bool snapsRight(double centreX, double width) => centreX >= width / 2;

/// Size grows a little with each growth stage (1..5).
double partnerSize(int stage) => 46.0 + (stage.clamp(1, 5) - 1) * 4.5;

/// The study partner floating over the app: bobs, hops now and then, can be
/// dragged to either edge, and talks when tapped. Never covers the keyboard,
/// and stands still when the phone asks for reduced motion.
class FloatingPartner extends ConsumerWidget {
  const FloatingPartner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(sessionProvider).isDemo) return const SizedBox.shrink();
    if (ref.watch(floatingPartnerHiddenProvider)) {
      return const SizedBox.shrink();
    }
    // No partner, still loading, or a failed call: nothing floats.
    final data = ref.watch(partnerProvider).asData?.value;
    if (data?.partner == null) return const SizedBox.shrink();
    // The raw view inset: a Scaffold hides the keyboard from its body's MediaQuery.
    if (View.of(context).viewInsets.bottom > 0) return const SizedBox.shrink();
    return _Buddy(data: data!);
  }
}

class _Buddy extends ConsumerStatefulWidget {
  const _Buddy({required this.data});
  final PartnerData data;

  @override
  ConsumerState<_Buddy> createState() => _BuddyState();
}

class _BuddyState extends ConsumerState<_Buddy> with TickerProviderStateMixin {
  static const _prefKey = 'partner_float_pos';
  static const _margin = 8.0;

  late final AnimationController _idle = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2800),
  );
  late final AnimationController _hop = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 520),
  );
  late final AnimationController _settle = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 280),
  );

  Timer? _hopTimer;
  Timer? _speechTimer;
  bool _right = true;
  double _dy = 0.68; // fraction of the free height
  Offset? _drag; // top-left while dragging
  Offset? _settleFrom;
  Offset? _settleTo;
  bool _speaking = false;
  bool _started = false;

  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    try {
      final saved = (await SharedPreferences.getInstance()).getString(_prefKey);
      if (saved == null || !mounted) return;
      final parts = saved.split(',');
      if (parts.length != 2) return;
      final dy = double.tryParse(parts[1]);
      if (dy == null) return;
      setState(() {
        _right = parts[0] == 'R';
        _dy = dy.clamp(0.0, 1.0);
      });
    } catch (_) {
      // No storage: keep the default corner.
    }
  }

  Future<void> _save() async {
    try {
      await (await SharedPreferences.getInstance()).setString(
        _prefKey,
        '${_right ? 'R' : 'L'},${_dy.toStringAsFixed(3)}',
      );
    } catch (_) {}
  }

  /// Starts or stops the idle loops with the phone's motion setting.
  void _syncMotion(bool reduced) {
    if (reduced) {
      _idle.stop();
      _hopTimer?.cancel();
      _started = false;
      return;
    }
    if (_started) return;
    _started = true;
    _idle.repeat(reverse: true);
    _hopTimer?.cancel();
    _hopTimer = Timer.periodic(const Duration(seconds: 11), (_) {
      if (mounted && _drag == null && !_speaking) _hop.forward(from: 0);
    });
  }

  @override
  void dispose() {
    _hopTimer?.cancel();
    _speechTimer?.cancel();
    _idle.dispose();
    _hop.dispose();
    _settle.dispose();
    super.dispose();
  }

  void _tap() {
    vmHaptic(VmHaptic.light);
    if (!VmMotion.reduced(context)) _hop.forward(from: 0);
    _speechTimer?.cancel();
    setState(() => _speaking = true);
    _speechTimer = Timer(const Duration(seconds: 6), () {
      if (mounted) setState(() => _speaking = false);
    });
  }

  Offset _home(Size area, double size) {
    final maxY = math.max(0.0, area.height - size - _margin * 2);
    return Offset(
      _right ? area.width - size - _margin : _margin,
      _margin + maxY * _dy,
    );
  }

  void _drop(Size area, double size, Offset at) {
    final maxY = math.max(1.0, area.height - size - _margin * 2);
    _right = snapsRight(at.dx + size / 2, area.width);
    _dy = ((at.dy - _margin) / maxY).clamp(0.0, 1.0);
    _settleFrom = at;
    _settleTo = _home(area, size);
    _drag = null;
    _settle.forward(from: 0).then((_) {
      if (mounted) setState(() => _settleFrom = _settleTo = null);
    });
    setState(() {});
    _save();
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final reduced = VmMotion.reduced(context);
    _syncMotion(reduced);
    final partner = widget.data.partner!;
    final size = partnerSize(partner.stage);

    return LayoutBuilder(
      builder: (context, box) {
        final area = Size(box.maxWidth, box.maxHeight);
        return AnimatedBuilder(
          animation: Listenable.merge([_idle, _hop, _settle]),
          builder: (context, _) {
            final home = _home(area, size);
            final settling = _settleFrom != null && _settleTo != null;
            final pos =
                _drag ??
                (settling
                    ? Offset.lerp(
                        _settleFrom,
                        _settleTo,
                        Curves.easeOutCubic.transform(_settle.value),
                      )!
                    : home);
            final bob = reduced ? 0.0 : math.sin(_idle.value * math.pi) * 6 - 3;
            final tilt = reduced
                ? 0.0
                : (math.sin(_idle.value * math.pi) - 0.5) * 0.08;
            // A hop: up, a little squash on landing.
            final h = _hop.value;
            final lift = math.sin(h * math.pi) * 18;
            final squash = h > 0.78
                ? math.sin((h - 0.78) / 0.22 * math.pi) * 0.1
                : 0.0;
            final dragging = _drag != null;

            return Stack(
              clipBehavior: Clip.none,
              children: [
                if (_speaking)
                  Positioned(
                    left: _right ? null : pos.dx,
                    right: _right ? area.width - pos.dx - size : null,
                    top: math.max(4, pos.dy - 74),
                    child: _Speech(
                      key: const Key('partner-speech'),
                      right: _right,
                      text: partnerSpeech(s, widget.data),
                      openLabel: s.t('Open', 'തുറക്കൂ'),
                      hideLabel: s.t('Hide', 'മറയ്ക്കൂ'),
                      onOpen: () {
                        setState(() => _speaking = false);
                        context.push('/partner');
                      },
                      onHide: () =>
                          ref
                                  .read(floatingPartnerHiddenProvider.notifier)
                                  .state =
                              true,
                    ),
                  ),
                Positioned(
                  left: pos.dx,
                  top: pos.dy,
                  width: size,
                  height: size + 14,
                  child: GestureDetector(
                    key: const Key('floating-partner'),
                    behavior: HitTestBehavior.opaque,
                    onTap: _tap,
                    onPanStart: (d) {
                      _speechTimer?.cancel();
                      setState(() {
                        _speaking = false;
                        _drag = pos;
                      });
                    },
                    onPanUpdate: (d) {
                      final cur = _drag ?? pos;
                      setState(() {
                        _drag = Offset(
                          (cur.dx + d.delta.dx).clamp(0.0, area.width - size),
                          (cur.dy + d.delta.dy).clamp(0.0, area.height - size),
                        );
                      });
                    },
                    onPanEnd: (_) => _drop(area, size, _drag ?? pos),
                    onPanCancel: () => _drop(area, size, _drag ?? pos),
                    child: Semantics(
                      button: true,
                      label: s.t(
                        'Your study partner ${partner.nickname}. Tap to hear from it, drag to move.',
                        'നിങ്ങളുടെ സ്റ്റഡി പാർട്ണർ ${partner.nickname}. സംസാരിക്കാൻ തൊടൂ, നീക്കാൻ വലിക്കൂ.',
                      ),
                      child: Column(
                        children: [
                          Transform.translate(
                            offset: Offset(0, bob - lift),
                            child: Transform.rotate(
                              angle: tilt,
                              child: Transform.scale(
                                scaleX: (dragging ? 1.14 : 1.0) + squash * 0.5,
                                scaleY: (dragging ? 1.14 : 1.0) - squash,
                                child: _Face(
                                  emoji: partner.kind.emoji,
                                  size: size,
                                  streak: widget.data.streak,
                                  glow: dragging,
                                ),
                              ),
                            ),
                          ),
                          // The shadow shrinks as the buddy rises.
                          Opacity(
                            opacity: (0.22 - (bob - lift).abs() * 0.004).clamp(
                              0.06,
                              0.22,
                            ),
                            child: Container(
                              width:
                                  size *
                                  (0.6 - (lift + (bob < 0 ? -bob : 0)) * 0.008),
                              height: 6,
                              decoration: BoxDecoration(
                                color: Colors.black,
                                borderRadius: BorderRadius.circular(6),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            );
          },
        );
      },
    );
  }
}

class _Face extends StatelessWidget {
  const _Face({
    required this.emoji,
    required this.size,
    required this.streak,
    required this.glow,
  });

  final String emoji;
  final double size;
  final int streak;
  final bool glow;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: Stack(
        clipBehavior: Clip.none,
        alignment: Alignment.center,
        children: [
          Container(
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: Colors.white,
              border: Border.all(
                color: VmColors.brand.withValues(alpha: 0.25),
                width: 2,
              ),
              boxShadow: [
                BoxShadow(
                  color: VmColors.brand.withValues(alpha: glow ? 0.35 : 0.18),
                  blurRadius: glow ? 18 : 10,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
          ),
          Text(emoji, style: TextStyle(fontSize: size * 0.58)),
          if (streak > 0)
            Positioned(
              right: -6,
              top: -6,
              child: Container(
                key: const Key('float-streak'),
                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                decoration: BoxDecoration(
                  color: VmColors.brand,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  '🔥$streak',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 10,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _Speech extends StatelessWidget {
  const _Speech({
    super.key,
    required this.right,
    required this.text,
    required this.openLabel,
    required this.hideLabel,
    required this.onOpen,
    required this.onHide,
  });

  final bool right;
  final String text;
  final String openLabel;
  final String hideLabel;
  final VoidCallback onOpen;
  final VoidCallback onHide;

  @override
  Widget build(BuildContext context) {
    final reduced = VmMotion.reduced(context);
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: reduced ? 1 : 0, end: 1),
      duration: VmMotion.enter,
      curve: VmMotion.curve,
      builder: (context, t, child) => Opacity(
        opacity: t,
        child: Transform.scale(
          scale: 0.92 + 0.08 * t,
          alignment: right ? Alignment.bottomRight : Alignment.bottomLeft,
          child: child,
        ),
      ),
      child: Material(
        elevation: 4,
        borderRadius: BorderRadius.circular(16),
        color: Colors.white,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 230),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(text, style: const TextStyle(fontSize: 13.5)),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    TextButton(
                      key: const Key('partner-open'),
                      onPressed: onOpen,
                      child: Text(openLabel),
                    ),
                    TextButton(
                      key: const Key('partner-hide'),
                      onPressed: onHide,
                      child: Text(
                        hideLabel,
                        style: TextStyle(color: VmColors.muted),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
