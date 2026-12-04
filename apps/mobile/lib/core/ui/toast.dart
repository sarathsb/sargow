import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'dart:async';

import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'motion.dart';

enum VmToastType { info, success, error }

/// Floating toast that drops from the top. One at a time, swipe up to dismiss,
/// announced to screen readers. Replaces SnackBar across the app.
class VmToast {
  static OverlayEntry? _entry;

  static void show(
    BuildContext context,
    String message, {
    VmToastType type = VmToastType.info,
    String? actionLabel,
    VoidCallback? onAction,
  }) => showOn(
    Overlay.of(context, rootOverlay: true),
    message,
    type: type,
    actionLabel: actionLabel,
    onAction: onAction,
  );

  /// For callers that grabbed the overlay before an `await`.
  static void showOn(
    OverlayState overlay,
    String message, {
    VmToastType type = VmToastType.info,
    String? actionLabel,
    VoidCallback? onAction,
  }) {
    if (!overlay.mounted) return;
    _remove(_entry);
    late final OverlayEntry entry;
    entry = OverlayEntry(
      builder: (_) => _ToastView(
        message: message,
        type: type,
        actionLabel: actionLabel,
        onAction: onAction,
        onGone: () => _remove(entry),
      ),
    );
    _entry = entry;
    vmHaptic(type == VmToastType.error ? VmHaptic.medium : VmHaptic.light);
    overlay.insert(entry);
  }

  static void _remove(OverlayEntry? entry) {
    if (entry == null || entry != _entry) return;
    _entry = null;
    if (entry.mounted) entry.remove();
  }
}

class _ToastView extends StatefulWidget {
  const _ToastView({
    required this.message,
    required this.type,
    required this.onGone,
    this.actionLabel,
    this.onAction,
  });

  final String message;
  final VmToastType type;
  final String? actionLabel;
  final VoidCallback? onAction;
  final VoidCallback onGone;

  @override
  State<_ToastView> createState() => _ToastViewState();
}

class _ToastViewState extends State<_ToastView>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: VmMotion.enter,
    reverseDuration: VmMotion.exit,
  )..forward();
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    final seconds = widget.actionLabel == null ? 4 : 6;
    _timer = Timer(Duration(seconds: seconds), _dismiss);
  }

  Future<void> _dismiss() async {
    _timer?.cancel();
    if (!mounted) return;
    await _c.reverse();
    widget.onGone();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final (icon, tone) = switch (widget.type) {
      VmToastType.success => (CupertinoIcons.checkmark_alt, const Color(0xFF35D39A)),
      VmToastType.error => (CupertinoIcons.exclamationmark, const Color(0xFFFF8A7D)),
      VmToastType.info => (CupertinoIcons.sparkles, VmColors.cyan),
    };
    final t = CurvedAnimation(
      parent: _c,
      curve: VmMotion.curve,
      reverseCurve: VmMotion.curveIn,
    );
    return Positioned(
      left: 16,
      right: 16,
      top: MediaQuery.paddingOf(context).top + 10,
      child: SlideTransition(
        position: Tween(begin: const Offset(0, -0.35), end: Offset.zero)
            .animate(t),
        child: FadeTransition(
          opacity: t,
          child: Semantics(
            liveRegion: true,
            child: GestureDetector(
              onVerticalDragEnd: (d) {
                if ((d.primaryVelocity ?? 0) < 0) _dismiss();
              },
              child: Material(
                color: const Color(0xFF0E2447),
                elevation: 10,
                shadowColor: const Color(0x66000000),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                  side: BorderSide(color: tone.withValues(alpha: 0.45)),
                ),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
                  child: Row(
                    children: [
                      Container(
                        width: 34,
                        height: 34,
                        decoration: BoxDecoration(
                          color: tone.withValues(alpha: 0.18),
                          shape: BoxShape.circle,
                        ),
                        child: Icon(icon, size: 20, color: tone),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          widget.message,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            height: 1.35,
                          ),
                        ),
                      ),
                      if (widget.actionLabel != null)
                        TextButton(
                          onPressed: () {
                            widget.onAction?.call();
                            _dismiss();
                          },
                          style: TextButton.styleFrom(foregroundColor: tone),
                          child: Text(widget.actionLabel!),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
