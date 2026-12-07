import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/quizzes/application/quiz_session_notifier.dart';
import 'package:sargow/features/quizzes/data/quiz_models.dart';
import 'package:sargow/features/quizzes/data/quiz_repository.dart';
import 'package:sargow/features/quizzes/presentation/quiz_player_screen.dart';

class _Repo implements QuizRepository {
  final checked = <List<String>>[];
  final saved = <List<Map<String, dynamic>>>[];

  @override
  Future<AnswerVerdict> checkAnswer({
    required String quizId,
    required String attemptId,
    required String questionId,
    required List<String> selectedKeys,
  }) async {
    checked.add(selectedKeys);
    return AnswerVerdict(
      questionId: questionId,
      correct: selectedKeys.join().trim() == '60',
      selectedKeys: [selectedKeys.join().trim()],
      correctKeys: const [],
      correctAnswer: '60 km/h',
    );
  }

  @override
  Future<void> saveProgress({
    required String quizId,
    required String attemptId,
    required List<Map<String, dynamic>> answers,
    bool mock = false,
  }) async => saved.add(answers);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<(QuizSessionNotifier, _Repo)> _pump(
  WidgetTester tester, {
  bool ml = false,
}) async {
  final repo = _Repo();
  final notifier = QuizSessionNotifier(repo);
  notifier.debugSetPlaying(
    quiz: QuizSummary(id: 'quiz-1', title: 'Speed', questionCount: 1),
    attempt: QuizAttempt(
      id: 'a1',
      status: 'IN_PROGRESS',
      startedAt: DateTime.now().toUtc(),
    ),
    questions: [
      QuizQuestion(
        id: 'q1',
        stem: 'A train covers 180 km in 3 hours. Speed in km/h?',
        type: 'NUMERIC',
        marks: 1,
        options: const [],
      ),
    ],
    instantFeedback: true,
  );
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        quizSessionProvider.overrideWith((ref) => notifier),
        appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
      ],
      child: const MaterialApp(home: QuizPlayerScreen(quizId: 'quiz-1')),
    ),
  );
  await tester.pumpAndSettle();
  return (notifier, repo);
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  testWidgets('type a number, check it and see the right answer', (
    tester,
  ) async {
    final (notifier, repo) = await _pump(tester);
    expect(find.text('Your answer (a number)'), findsOneWidget);
    expect(find.text('Check'), findsNothing);

    await tester.enterText(find.byType(TextField), '45');
    await tester.pump();
    expect(notifier.state.selectedKeys['q1'], ['45']);

    await tester.tap(find.text('Check'));
    await tester.pumpAndSettle();
    expect(repo.checked.single, ['45']);
    expect(find.text('Not quite'), findsOneWidget);
    expect(find.text('Answer: 60 km/h'), findsOneWidget);

    // Locked after the check.
    final field = tester.widget<TextField>(find.byType(TextField));
    expect(field.enabled, isFalse);
  });

  testWidgets('typing is saved once, after a pause', (tester) async {
    final (_, repo) = await _pump(tester);
    await tester.enterText(find.byType(TextField), '6');
    await tester.pump(const Duration(milliseconds: 200));
    await tester.enterText(find.byType(TextField), '60');
    await tester.pump(const Duration(milliseconds: 800));
    expect(repo.saved, hasLength(1));
    expect(repo.saved.single.single['selectedKeys'], ['60']);
  });

  testWidgets('clearing the field leaves the question unanswered', (
    tester,
  ) async {
    final (notifier, _) = await _pump(tester);
    await tester.enterText(find.byType(TextField), '60');
    await tester.enterText(find.byType(TextField), '   ');
    await tester.pump(const Duration(seconds: 1));
    expect(notifier.state.isAnswered('q1'), isFalse);
  });

  testWidgets('Malayalam label', (tester) async {
    await _pump(tester, ml: true);
    expect(find.text('നിങ്ങളുടെ ഉത്തരം (സംഖ്യ)'), findsOneWidget);
  });
}
