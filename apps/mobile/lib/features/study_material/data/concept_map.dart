import 'dart:ui';

class ConceptNode {
  const ConceptNode({required this.id, required this.label});

  final String id;
  final Map<String, String> label;
}

class ConceptEdge {
  const ConceptEdge({required this.from, required this.to, this.label});

  final String from;
  final String to;
  final Map<String, String>? label;
}

Map<String, String> _labels(Object? value) {
  if (value is! Map) return const {};
  return {
    for (final e in value.entries)
      if (e.value is String) e.key.toString(): e.value as String,
  };
}

/// A chapter's concept map as sent by the API (already validated there).
class ConceptMap {
  const ConceptMap({required this.nodes, required this.edges});

  final List<ConceptNode> nodes;
  final List<ConceptEdge> edges;

  factory ConceptMap.fromJson(Map<String, dynamic> json) {
    final nodes = (json['nodes'] as List? ?? const [])
        .whereType<Map>()
        .map(
          (n) =>
              ConceptNode(id: n['id'].toString(), label: _labels(n['label'])),
        )
        .toList();
    final edges = (json['edges'] as List? ?? const [])
        .whereType<Map>()
        .map(
          (e) => ConceptEdge(
            from: e['from'].toString(),
            to: e['to'].toString(),
            label: e['label'] == null ? null : _labels(e['label']),
          ),
        )
        .toList();
    return ConceptMap(nodes: nodes, edges: edges);
  }
}

/// Margin around the drawing, so node chips centred on edge positions fit.
const double kConceptMapMargin = 80;

/// Lays nodes out top-down by level from the root (a node with no incoming
/// links, else the first node). Each level is centred. Nodes the root can't
/// reach go on one extra level at the bottom. Positions are node centres,
/// never negative, and the same input always gives the same output.
Map<String, Offset> layoutConceptMap(
  ConceptMap map, {
  double levelGap = 140,
  double nodeGap = 120,
}) {
  if (map.nodes.isEmpty) return const {};
  final ids = map.nodes.map((n) => n.id).toList();
  final children = <String, List<String>>{for (final id in ids) id: []};
  final hasIncoming = <String>{};
  for (final e in map.edges) {
    if (!children.containsKey(e.from) || !children.containsKey(e.to)) continue;
    children[e.from]!.add(e.to);
    hasIncoming.add(e.to);
  }
  final root = ids.firstWhere(
    (id) => !hasIncoming.contains(id),
    orElse: () => ids.first,
  );

  final levels = <List<String>>[];
  final seen = <String>{root};
  var current = [root];
  while (current.isNotEmpty) {
    levels.add(current);
    final next = <String>[];
    for (final id in current) {
      for (final child in children[id]!) {
        if (seen.add(child)) next.add(child);
      }
    }
    current = next;
  }
  final unreachable = ids.where((id) => !seen.contains(id)).toList();
  if (unreachable.isNotEmpty) levels.add(unreachable);

  final widest = levels.map((l) => l.length).reduce((a, b) => a > b ? a : b);
  final fullWidth = (widest - 1) * nodeGap;
  final positions = <String, Offset>{};
  for (var depth = 0; depth < levels.length; depth++) {
    final level = levels[depth];
    final start = (fullWidth - (level.length - 1) * nodeGap) / 2;
    for (var i = 0; i < level.length; i++) {
      positions[level[i]] = Offset(
        kConceptMapMargin + start + i * nodeGap,
        kConceptMapMargin + depth * levelGap,
      );
    }
  }
  return positions;
}
