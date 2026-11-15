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
          (n) => ConceptNode(id: n['id'].toString(), label: _labels(n['label'])),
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
