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
  @override
  Future<AnswerVerdict> checkAnswer({
    required String quizId,
    required String attemptId,
    required String questionId,
    required List<String> selectedKeys,
  }) async => AnswerVerdict(
    questionId: questionId,
    correct: selectedKeys.join() == 'B',
    selectedKeys: selectedKeys,
    correctKeys: const ['B'],
    explanation: 'Article 17 does it.',
  );

  @override
  Future<void> saveProgress({
    required String quizId,
    required String attemptId,
    required List<Map<String, dynamic>> answers,
    bool mock = false,
  }) async {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

QuizQuestion _question(String id) => QuizQuestion(
  id: id,
  stem: 'Which article abolishes untouchability?',
  type: 'MCQ',
  marks: 1,
  options: [
    QuizOption(id: '$id-a', key: 'A', text: 'Article 14'),
    QuizOption(id: '$id-b', key: 'B', text: 'Article 17'),
  ],
);

Future<QuizSessionNotifier> _pump(
  WidgetTester tester, {
  required bool instant,
  bool ml = false,
}) async {
  final notifier = QuizSessionNotifier(_Repo());
  notifier.debugSetPlaying(
    quiz: QuizSummary(id: 'quiz-1', title: 'Daily', questionCount: 2),
    attempt: QuizAttempt(
      id: 'a1',
      status: 'IN_PROGRESS',
      startedAt: DateTime.now().toUtc(),
    ),
    questions: [_question('q1'), _question('q2')],
    instantFeedback: instant,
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
  return notifier;
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  testWidgets('pick, check, see why, then next and finish', (tester) async {
    await _pump(tester, instant: true);
    expect(find.text('Check'), findsNothing);
    expect(find.text('Skip'), findsNothing);

    await tester.tap(find.text('Article 14'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Check'));
    await tester.pumpAndSettle();

    expect(find.text('Not quite'), findsOneWidget);
    expect(find.text('Article 17 does it.'), findsOneWidget);

    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    expect(find.text('Question 2 of 2 · 1 mark'), findsOneWidget);
    expect(find.text('Finish'), findsOneWidget);
  });

  testWidgets('exam style has no Check, Submit only on the last', (
    tester,
  ) async {
    await _pump(tester, instant: false);
    await tester.tap(find.text('Article 17'));
    await tester.pumpAndSettle();
    expect(find.text('Check'), findsNothing);
    expect(find.text('Submit'), findsNothing);

    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    expect(find.text('Submit'), findsOneWidget);
    expect(find.text('Back'), findsOneWidget);
  });

  testWidgets('the question grid can submit from any question', (tester) async {
    await _pump(tester, instant: false);
    await tester.tap(find.byTooltip('All questions'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Submit'));
    await tester.pumpAndSettle();
    expect(find.text('Submit quiz?'), findsOneWidget);
  });

  testWidgets('the last question can finish without checking the pick', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    final notifier = await _pump(tester, instant: true);
    notifier.goToIndex(1);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Article 14'));
    await tester.pumpAndSettle();

    expect(find.text('Check'), findsOneWidget);
    await tester.tap(find.text('Finish'));
    await tester.pumpAndSettle();
    expect(find.text('Submit quiz?'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('after a pick, Next is the big button and Check the light one', (
    tester,
  ) async {
    await _pump(tester, instant: true);
    await tester.tap(find.text('Article 14'));
    await tester.pumpAndSettle();

    expect(find.widgetWithText(FilledButton, 'Next'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Check'), findsNothing);
    expect(find.widgetWithText(TextButton, 'Check'), findsOneWidget);
    expect(
      tester.getSize(find.widgetWithText(FilledButton, 'Next')).width,
      greaterThan(
        tester.getSize(find.widgetWithText(TextButton, 'Check')).width,
      ),
    );
  });

  testWidgets('on the last question Finish is big and Check light', (
    tester,
  ) async {
    final notifier = await _pump(tester, instant: true);
    notifier.goToIndex(1);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Article 14'));
    await tester.pumpAndSettle();

    expect(find.widgetWithText(FilledButton, 'Finish'), findsOneWidget);
    expect(find.widgetWithText(TextButton, 'Check'), findsOneWidget);
  });

  testWidgets('Malayalam buttons fit a small phone on a later question', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    final notifier = await _pump(tester, instant: true, ml: true);
    notifier.goToIndex(1);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Article 14'));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
  });

  testWidgets('back asks before leaving a running quiz', (tester) async {
    await _pump(tester, instant: true);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('Leave quiz?'), findsOneWidget);

    await tester.tap(find.text('Stay'));
    await tester.pumpAndSettle();
    expect(find.text('Article 14'), findsOneWidget);
  });

  testWidgets('fits a small phone with large text', (tester) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearAllTestValues);

    await _pump(tester, instant: true);
    await tester.tap(find.text('Article 14'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Check'));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
  });
}
