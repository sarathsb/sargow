import 'package:flutter/material.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/ui/motion.dart';
import '../../../../core/ui/notebook.dart';

/// Covers the paper while the server marks it: a pen drawing a tick.
class MarkingOverlay extends StatefulWidget {
  const MarkingOverlay({super.key, required this.strings});
  final AppStrings strings;

  @override
  State<MarkingOverlay> createState() => _MarkingOverlayState();
}

class _MarkingOverlayState extends State<MarkingOverlay> {
  int _stroke = 0;

  @override
  Widget build(BuildContext context) {
    final label = widget.strings.t(
      'Marking your answers',
      'ഉത്തരങ്ങൾ പരിശോധിക്കുന്നു',
    );
    return Semantics(
      liveRegion: true,
      label: label,
      child: ColoredBox(
        color: VmColors.surface.withValues(alpha: 0.96),
        child: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // Draws the tick again while waiting. A bounded number of times,
              // so tests and idle phones come to rest.
              TweenAnimationBuilder<double>(
                key: ValueKey(_stroke),
                tween: Tween(begin: 0, end: 1),
                duration: const Duration(milliseconds: 900),
                onEnd: () {
                  if (mounted && _stroke < 6 && !VmMotion.reduced(context)) {
                    setState(() => _stroke++);
                  }
                },
                builder: (_, _, child) => child!,
                child: VmPenMark(
                  VmMark.tick,
                  color: VmColors.brand,
                  width: 96,
                  height: 96,
                  stroke: 7,
                ),
              ),
              const SizedBox(height: 12),
              Text(label, style: TextStyle(color: VmColors.inkSoft)),
            ],
          ),
        ),
      ),
    );
  }
}
