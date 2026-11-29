import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/ui/vm_widgets.dart';
import '../../data/concept_map.dart';

const double _nodeWidth = 110;

/// Draws a concept map top-down; pinch to zoom, drag to pan.
class ConceptMapScreen extends ConsumerWidget {
  const ConceptMapScreen({super.key, required this.map, required this.title});

  final ConceptMap map;
  final String title;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ml = ref.watch(appStringsProvider).ml;
    final positions = layoutConceptMap(map);
    var width = 0.0;
    var height = 0.0;
    for (final p in positions.values) {
      if (p.dx > width) width = p.dx;
      if (p.dy > height) height = p.dy;
    }
    // The layout puts the root alone on the top level.
    final rootId = positions.entries
        .reduce((a, b) => a.value.dy <= b.value.dy ? a : b)
        .key;
    final size = Size(width + kConceptMapMargin, height + kConceptMapMargin);

    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: Text(title)),
      body: InteractiveViewer(
        constrained: false,
        minScale: 0.4,
        maxScale: 3,
        boundaryMargin: const EdgeInsets.all(120),
        child: SizedBox(
          width: size.width,
          height: size.height,
          child: Stack(
            children: [
              Positioned.fill(
                child: CustomPaint(
                  painter: _EdgePainter(map: map, positions: positions),
                ),
              ),
              for (final node in map.nodes)
                if (positions[node.id] case final p?)
                  Positioned(
                    left: p.dx - _nodeWidth / 2,
                    top: p.dy - 22,
                    width: _nodeWidth,
                    child: _NodeChip(
                      label: vmLocalized(node.label, ml: ml),
                      isRoot: node.id == rootId,
                    ),
                  ),
            ],
          ),
        ),
      ),
    );
  }
}

class _NodeChip extends StatelessWidget {
  const _NodeChip({required this.label, required this.isRoot});

  final String label;
  final bool isRoot;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
      decoration: BoxDecoration(
        color: isRoot ? VmColors.navy : VmColors.card,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: isRoot ? VmColors.navy : VmColors.line),
      ),
      child: Text(
        label,
        textAlign: TextAlign.center,
        maxLines: 3,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          fontSize: 12.5,
          fontWeight: FontWeight.w600,
          color: isRoot ? Colors.white : VmColors.ink,
        ),
      ),
    );
  }
}

class _EdgePainter extends CustomPainter {
  _EdgePainter({required this.map, required this.positions});

  final ConceptMap map;
  final Map<String, Offset> positions;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = VmColors.muted
      ..strokeWidth = 1.6
      ..style = PaintingStyle.stroke;
    for (final e in map.edges) {
      final from = positions[e.from];
      final to = positions[e.to];
      if (from == null || to == null) continue;
      canvas.drawLine(from, to, paint);
    }
  }

  @override
  bool shouldRepaint(_EdgePainter old) =>
      old.map != map || old.positions != positions;
}
