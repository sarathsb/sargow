/// The API sends Prisma Decimal columns as JSON strings ("1.50").
double? _decimal(dynamic value) {
  if (value is num) return value.toDouble();
  return double.tryParse(value?.toString() ?? '');
}

class LocalizedText {
  const LocalizedText(this.values);
  final Map<String, String> values;

  factory LocalizedText.fromJson(dynamic raw) {
    if (raw is Map) {
      return LocalizedText(
        raw.map((k, v) => MapEntry(k.toString(), v?.toString() ?? '')),
      );
    }
    return LocalizedText({'en': raw?.toString() ?? ''});
  }

  String get en {
    final direct = values['en'];
    if (direct != null && direct.isNotEmpty) return direct;
    if (values.isEmpty) return '';
    return values.values.first;
  }

  String text([String locale = 'en']) =>
      values[locale]?.isNotEmpty == true ? values[locale]! : en;
}

class QuizSummary {
  QuizSummary({
    required this.id,
    required this.title,
    this.description,
    this.durationSec,
    this.totalMarks,
    this.questionCount,
    this.isPremium = false,
    this.isDaily = false,
  });

  final String id;
  final String title;
  final String? description;
  final int? durationSec;
  final int? totalMarks;
  final int? questionCount;
  final bool isPremium;
  final bool isDaily;

  factory QuizSummary.fromJson(Map<String, dynamic> json) {
    final title = LocalizedText.fromJson(json['title']).en;
    final description = json['description'] == null
        ? null
        : LocalizedText.fromJson(json['description']).en;
    final count = json['_count'] is Map
        ? (json['_count'] as Map)['questions'] as int?
        : json['questionCount'] as int?;
    return QuizSummary(
      id: json['id'] as String,
      title: title.isEmpty ? 'Quiz' : title,
      description: description,
      durationSec: json['durationSec'] as int?,
      totalMarks: json['totalMarks'] as int?,
      questionCount: count,
      isPremium: json['isPremium'] == true,
      isDaily: json['isDaily'] == true,
    );
  }
}

class QuizOption {
  QuizOption({
    required this.id,
    required this.key,
    required this.text,
    this.isCorrect,
  });

  final String id;
  final String key;
  final String text;
  final bool? isCorrect;

  factory QuizOption.fromJson(Map<String, dynamic> json) {
    return QuizOption(
      id: json['id']?.toString() ?? json['key'].toString(),
      key: json['key'].toString(),
      text: LocalizedText.fromJson(json['text']).en,
      isCorrect: json['isCorrect'] as bool?,
    );
  }
}

/// NUMERIC and FILL_BLANK questions are answered by typing, not picking.
bool isTypedQuestionType(String? type) =>
    type == 'NUMERIC' || type == 'FILL_BLANK';

/// Longest typed answer the server keeps.
const maxTypedAnswerLength = 200;

class QuizQuestion {
  QuizQuestion({
    required this.id,
    required this.stem,
    required this.type,
    required this.marks,
    required this.options,
  });

  final String id;
  final String stem;
  final String type;
  final int marks;
  final List<QuizOption> options;

  /// The learner types the answer (NUMERIC, FILL_BLANK); no options.
  bool get isTyped => isTypedQuestionType(type);

  factory QuizQuestion.fromJson(Map<String, dynamic> json) {
    return QuizQuestion(
      id: json['id'] as String,
      stem: LocalizedText.fromJson(json['stem']).en,
      type: json['type']?.toString() ?? 'MCQ',
      marks: (json['marks'] as num?)?.toInt() ?? 1,
      options: ((json['options'] as List?) ?? [])
          .map((e) => QuizOption.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList(),
    );
  }
}

class QuizAttempt {
  QuizAttempt({
    required this.id,
    required this.status,
    required this.startedAt,
    this.quizId,
    this.submittedAt,
    this.durationSec,
    this.score,
    this.maxScore,
    this.correctCount = 0,
    this.wrongCount = 0,
    this.skippedCount = 0,
    this.accuracy,
    this.timeTakenSec,
  });

  final String id;
  final String? quizId;
  final String status;
  final DateTime startedAt;
  final DateTime? submittedAt;
  final int? durationSec;
  final double? score;
  final double? maxScore;
  final int correctCount;
  final int wrongCount;
  final int skippedCount;
  final double? accuracy;
  final int? timeTakenSec;

  bool get isTerminal =>
      status == 'SUBMITTED' || status == 'AUTO_SUBMITTED';

  factory QuizAttempt.fromJson(Map<String, dynamic> json) {
    return QuizAttempt(
      id: json['id'] as String,
      quizId: json['quizId'] as String?,
      status: json['status']?.toString() ?? 'IN_PROGRESS',
      startedAt: DateTime.parse(json['startedAt'] as String),
      submittedAt: json['submittedAt'] == null
          ? null
          : DateTime.parse(json['submittedAt'] as String),
      durationSec: json['durationSec'] as int?,
      score: _decimal(json['score']),
      maxScore: _decimal(json['maxScore']),
      correctCount: (json['correctCount'] as num?)?.toInt() ?? 0,
      wrongCount: (json['wrongCount'] as num?)?.toInt() ?? 0,
      skippedCount: (json['skippedCount'] as num?)?.toInt() ?? 0,
      accuracy: _decimal(json['accuracy']),
      timeTakenSec: (json['timeTakenSec'] as num?)?.toInt(),
    );
  }
}

class QuizReviewItem {
  QuizReviewItem({
    required this.questionId,
    required this.stem,
    required this.options,
    required this.selectedKeys,
    required this.correctKeys,
    this.explanation,
    this.isCorrect,
    this.markedForReview = false,
    this.provenance = const {},
    this.type = 'MCQ',
    this.correctAnswer,
  });

  final String type;

  /// For typed questions: the right answer as the server shows it.
  final String? correctAnswer;
  bool get isTyped => isTypedQuestionType(type);

  /// Source and answer-key fields as the server sent them.
  final Map<String, dynamic> provenance;
  final String questionId;
  final String stem;
  final String? explanation;
  final List<QuizOption> options;
  final List<String> selectedKeys;
  final List<String> correctKeys;
  final bool? isCorrect;
  final bool markedForReview;

  factory QuizReviewItem.fromJson(Map<String, dynamic> json) {
    return QuizReviewItem(
      questionId: json['questionId'] as String,
      stem: LocalizedText.fromJson(json['stem']).en,
      explanation: json['explanation'] == null
          ? null
          : LocalizedText.fromJson(json['explanation']).en,
      options: ((json['options'] as List?) ?? [])
          .map((e) => QuizOption.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList(),
      selectedKeys: ((json['selectedKeys'] as List?) ?? [])
          .map((e) => e.toString())
          .toList(),
      correctKeys: ((json['correctKeys'] as List?) ?? [])
          .map((e) => e.toString())
          .toList(),
      isCorrect: json['isCorrect'] as bool?,
      markedForReview: json['markedForReview'] == true,
      provenance: json,
      type: json['type']?.toString() ?? 'MCQ',
      correctAnswer: json['correctAnswer']?.toString(),
    );
  }
}

class MockStanding {
  const MockStanding({
    required this.rank,
    required this.total,
    required this.percentile,
  });

  final int rank;
  final int total;
  final double percentile;

  static MockStanding? fromJson(Object? json) {
    if (json is! Map) return null;
    return MockStanding(
      rank: (json['rank'] as num).toInt(),
      total: (json['total'] as num).toInt(),
      percentile: (json['percentile'] as num).toDouble(),
    );
  }
}

class QuizResult {
  QuizResult({
    required this.attempt,
    required this.review,
    this.quizTitle,
    this.standing,
    this.subjects = const [],
  });

  /// Mock tests: marks and counts per subject.
  final List<Map<String, dynamic>> subjects;
  final MockStanding? standing;
  final QuizAttempt attempt;
  final List<QuizReviewItem> review;
  final String? quizTitle;

  factory QuizResult.fromJson(Map<String, dynamic> json) {
    final attemptRaw = json['attempt'] is Map
        ? Map<String, dynamic>.from(json['attempt'] as Map)
        : json;
    final quiz = json['quiz'] is Map
        ? Map<String, dynamic>.from(json['quiz'] as Map)
        : null;
    return QuizResult(
      attempt: QuizAttempt.fromJson(attemptRaw),
      review: ((json['review'] as List?) ?? [])
          .map((e) => QuizReviewItem.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList(),
      quizTitle: quiz == null ? null : LocalizedText.fromJson(quiz['title']).en,
      standing: MockStanding.fromJson(json['standing']),
      subjects: [
        for (final e in (json['subjects'] as List?) ?? const [])
          Map<String, dynamic>.from(e as Map),
      ],
    );
  }
}

/// The server's answer to "was I right?". The question is locked from then on.
class AnswerVerdict {
  const AnswerVerdict({
    required this.questionId,
    required this.correct,
    required this.selectedKeys,
    required this.correctKeys,
    this.explanation,
    this.correctAnswer,
  });

  /// For typed questions: the right answer as the server shows it.
  final String? correctAnswer;
  final String questionId;
  final bool correct;
  final List<String> selectedKeys;
  final List<String> correctKeys;
  final String? explanation;

  factory AnswerVerdict.fromJson(Map<String, dynamic> json) {
    List<String> keys(Object? raw) => [
      for (final k in (raw as List?) ?? const []) k.toString(),
    ];
    final explanation = json['explanation'] == null
        ? null
        : LocalizedText.fromJson(json['explanation']).en;
    return AnswerVerdict(
      questionId: json['questionId'].toString(),
      correct: json['correct'] == true,
      selectedKeys: keys(json['selectedKeys']),
      correctKeys: keys(json['correctKeys']),
      explanation: (explanation?.isEmpty ?? true) ? null : explanation,
      correctAnswer: json['correctAnswer']?.toString(),
    );
  }
}

class QuizStartPayload {
  QuizStartPayload({
    required this.attempt,
    required this.questions,
    required this.resumed,
    required this.serverNow,
    this.endsAt,
    this.alreadyCompleted,
    this.savedAnswers = const {},
    this.markedForReview = const {},
    this.instantFeedback = false,
    this.verdicts = const {},
  });

  /// True when the learner may check each answer (never for exam papers).
  final bool instantFeedback;

  /// Already checked answers of a resumed attempt, by question id.
  final Map<String, AnswerVerdict> verdicts;

  /// Answers the server kept from before the app was left, by question id.
  final Map<String, List<String>> savedAnswers;
  final Set<String> markedForReview;

  final QuizAttempt attempt;
  final List<QuizQuestion> questions;
  final bool resumed;
  final DateTime serverNow;

  /// Hard deadline set by the server for exam papers: the earlier of the
  /// paper's own time and the close of the exam window.
  final DateTime? endsAt;
  final QuizResult? alreadyCompleted;

  factory QuizStartPayload.fromJson(Map<String, dynamic> json) {
    // Expired in-progress attempts may auto-submit and return result payload.
    if (json['review'] is List && json['attempt'] is Map) {
      final result = QuizResult.fromJson(json);
      return QuizStartPayload(
        attempt: result.attempt,
        questions: const [],
        resumed: false,
        serverNow: DateTime.now().toUtc(),
        alreadyCompleted: result,
      );
    }

    return QuizStartPayload(
      attempt: QuizAttempt.fromJson(
        Map<String, dynamic>.from(json['attempt'] as Map),
      ),
      questions: ((json['questions'] as List?) ?? [])
          .map((e) => QuizQuestion.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList(),
      resumed: json['resumed'] == true,
      endsAt: json['endsAt'] == null
          ? null
          : DateTime.parse(json['endsAt'] as String),
      savedAnswers: {
        for (final a in (json['savedAnswers'] as List?) ?? const [])
          if (a is Map && a['questionId'] is String)
            a['questionId'] as String: [
              for (final k in (a['selectedKeys'] as List?) ?? const [])
                k.toString(),
            ],
      },
      markedForReview: {
        for (final a in (json['savedAnswers'] as List?) ?? const [])
          if (a is Map && a['markedForReview'] == true)
            a['questionId'].toString(),
      },
      instantFeedback: json['instantFeedback'] == true,
      verdicts: {
        for (final a in (json['savedAnswers'] as List?) ?? const [])
          if (a is Map && a['correct'] is bool)
            a['questionId'].toString(): AnswerVerdict.fromJson(
              Map<String, dynamic>.from(a),
            ),
      },
      serverNow: json['serverNow'] == null
          ? DateTime.now().toUtc()
          : DateTime.parse(json['serverNow'] as String),
    );
  }
}
