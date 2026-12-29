/// What a study material is, which decides how the app opens it.
/// Mirrors the API's `MaterialKind` enum.
enum MaterialKind {
  note('NOTE'),
  pdf('PDF'),
  topicReview('TOPIC_REVIEW'),
  image('IMAGE'),
  video('VIDEO'),
  interactive('INTERACTIVE'),
  conceptMap('CONCEPT_MAP'),
  formulaSheet('FORMULA_SHEET'),
  questionPaper('QUESTION_PAPER');

  const MaterialKind(this.apiName);

  final String apiName;

  static MaterialKind? _byApiName(String value) {
    for (final k in MaterialKind.values) {
      if (k.apiName == value) return k;
    }
    return null;
  }

  /// Reads `kind`; falls back to the legacy free-text `materialType` with the
  /// same rules as the API migration (NOTE* or TEXT is a note, unknown is pdf).
  static MaterialKind fromJson(Map<String, dynamic> m) {
    final kind = m['kind'];
    if (kind is String) {
      final match = _byApiName(kind.toUpperCase());
      if (match != null) return match;
    }
    final legacy = (m['materialType'] ?? '').toString().trim().toUpperCase();
    if (legacy.startsWith('NOTE') || legacy == 'TEXT') return MaterialKind.note;
    return _byApiName(legacy) ?? MaterialKind.pdf;
  }
}

/// The chapter's revision sheet: its first topic review, if it has one.
Map<String, dynamic>? revisionSheetOf(List<Map<String, dynamic>> materials) {
  for (final m in materials) {
    if (MaterialKind.fromJson(m) == MaterialKind.topicReview) return m;
  }
  return null;
}
