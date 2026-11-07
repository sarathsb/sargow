import 'package:flutter_test/flutter_test.dart';
import 'package:vidhyamithru_mobile/features/quizzes/data/quiz_models.dart';

void main() {
  test('QuizAttempt reads Prisma Decimal strings from the API', () {
    final attempt = QuizAttempt.fromJson({
      'id': 'a1',
      'status': 'IN_PROGRESS',
      'startedAt': '2026-11-07T12:14:17.504Z',
      'durationSec': 600,
      'score': '2.50',
      'maxScore': '10',
      'accuracy': null,
    });
    expect(attempt.score, 2.5);
    expect(attempt.maxScore, 10);
    expect(attempt.accuracy, isNull);
  });
}
