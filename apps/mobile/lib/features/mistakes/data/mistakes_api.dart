import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../quizzes/application/quiz_session_notifier.dart';
import '../../quizzes/data/quiz_models.dart';

class MistakeCard {
  const MistakeCard({
    required this.questionId,
    required this.stem,
    required this.options,
    required this.due,
    this.topic,
    this.type = 'MCQ',
  });

  final String type;

  /// NUMERIC / FILL_BLANK: typed, no options.
  bool get isTyped => isTypedQuestionType(type);
  final String questionId;
  final String stem;
  final List<(String key, String text)> options;
  final bool due;
  final String? topic;

  factory MistakeCard.fromJson(Map<String, dynamic> json) => MistakeCard(
    questionId: json['questionId'] as String,
    stem: LocalizedText.fromJson(json['stem']).en,
    options: [
      for (final o in (json['options'] as List? ?? const []))
        (
          (o as Map)['key'].toString(),
          LocalizedText.fromJson(o['text']).en,
        ),
    ],
    due: json['due'] == true,
    type: json['type']?.toString() ?? 'MCQ',
    topic: json['topic'] == null
        ? null
        : LocalizedText.fromJson(json['topic']).en,
  );
}

class MistakeBook {
  const MistakeBook({
    required this.total,
    required this.due,
    required this.cards,
  });

  static const empty = MistakeBook(total: 0, due: 0, cards: []);

  final int total;
  final int due;
  final List<MistakeCard> cards;

  /// Today's short set: the most overdue five.
  List<MistakeCard> get dailyFive =>
      cards.where((c) => c.due).take(5).toList();

  factory MistakeBook.fromJson(Map<String, dynamic> json) => MistakeBook(
    total: (json['total'] as num).toInt(),
    due: (json['due'] as num).toInt(),
    cards: [
      for (final c in (json['cards'] as List))
        MistakeCard.fromJson(Map<String, dynamic>.from(c as Map)),
    ],
  );
}

class MistakeResult {
  const MistakeResult({
    required this.correct,
    required this.correctKeys,
    required this.resolved,
    this.explanation,
    this.correctAnswer,
  });

  /// For typed questions: the right answer as the server shows it.
  final String? correctAnswer;
  final bool correct;
  final List<String> correctKeys;
  final bool resolved;
  final String? explanation;
}

abstract class MistakesApi {
  Future<MistakeBook> load();
  Future<MistakeResult> answer(String questionId, String key);
}

class _LiveMistakesApi implements MistakesApi {
  _LiveMistakesApi(this._api);
  final ApiClient _api;

  @override
  Future<MistakeBook> load() async {
    final res = await _api.get('/me/mistakes');
    return MistakeBook.fromJson(Map<String, dynamic>.from(res['data'] as Map));
  }

  @override
  Future<MistakeResult> answer(String questionId, String key) async {
    final res = await _api.post(
      '/me/mistakes/$questionId/answer',
      data: {
        'selectedKeys': [key],
      },
    );
    final data = Map<String, dynamic>.from(res['data'] as Map);
    return MistakeResult(
      correct: data['correct'] == true,
      correctKeys: [for (final k in data['correctKeys'] as List) k.toString()],
      resolved: data['resolved'] == true,
      correctAnswer: data['correctAnswer']?.toString(),
      explanation: data['explanation'] == null
          ? null
          : LocalizedText.fromJson(data['explanation']).en,
    );
  }
}

/// Explicit demo mode only: two sample cards, answered on the phone.
class DemoMistakesApi implements MistakesApi {
  @override
  Future<MistakeBook> load() async => const MistakeBook(
    total: 2,
    due: 2,
    cards: [
      MistakeCard(
        questionId: 'demo-1',
        stem: 'Which article of the Constitution abolishes untouchability?',
        options: [('A', 'Article 14'), ('B', 'Article 17'), ('C', 'Article 21')],
        due: true,
        topic: 'Polity',
      ),
      MistakeCard(
        questionId: 'demo-2',
        stem: 'Simple interest on ₹1000 at 10% for 2 years?',
        options: [('A', '₹100'), ('B', '₹200'), ('C', '₹210')],
        due: true,
        topic: 'Simple Interest',
      ),
    ],
  );

  @override
  Future<MistakeResult> answer(String questionId, String key) async =>
      MistakeResult(
        correct: key == 'B',
        correctKeys: const ['B'],
        resolved: false,
      );
}

final mistakesApiProvider = Provider<MistakesApi>(
  (ref) => ref.watch(sessionProvider).isDemo
      ? DemoMistakesApi()
      : _LiveMistakesApi(ref.watch(apiClientProvider)),
);

final mistakeBookProvider = FutureProvider.autoDispose<MistakeBook>((ref) {
  // A new quiz result may have added cards.
  ref.watch(quizSessionProvider.select((s) => s.result));
  return ref.watch(mistakesApiProvider).load();
});
