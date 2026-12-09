import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/celebration/result_celebration.dart';
import 'package:sargow/features/quizzes/application/quiz_session_notifier.dart';
import 'package:sargow/features/quizzes/data/quiz_models.dart';
import 'package:sargow/features/quizzes/data/quiz_repository.dart';
import 'package:sargow/features/quizzes/presentation/quiz_intro_screen.dart';
import 'package:sargow/features/quizzes/presentation/quiz_result_screen.dart';
import 'package:sargow/features/quizzes/presentation/quiz_review_screen.dart';

class _Repo implements QuizRepository {
  var starts = 0;

  @override
  Future<QuizSummary> fetchQuiz(String quizId) async => QuizSummary(
    id: quizId,
    title: 'Polity basics',
    questionCount: 10,
    totalMarks: 10,
  );

  @override
  Future<QuizStartPayload> startQuiz(String quizId) async {
    starts++;
    throw QuizApiException('stop here');
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

QuizReviewItem _item(String id, bool? correct) => QuizReviewItem(
  questionId: id,
  stem: 'Question $id',
  options: [QuizOption(id: '$id-a', key: 'A', text: 'One')],
  selectedKeys: correct == null ? const [] : const ['A'],
  correctKeys: const ['A'],
  isCorrect: correct,
);

QuizResult _result({required int wrong}) => QuizResult(
  attempt: QuizAttempt(
    id: 'a1',
    status: 'SUBMITTED',
    startedAt: DateTime.now().toUtc(),
    score: 1,
    maxScore: 3,
    correctCount: 1,
    wrongCount: wrong,
    skippedCount: 1,
  ),
  review: [_item('right', true), _item('wrong', false), _item('skipped', null)],
);

Future<void> _pump(
  WidgetTester tester,
  Widget screen,
  QuizSessionNotifier notifier,
) async {
  await tester.pumpWidget(
    ProviderScope(
      key: UniqueKey(),
      overrides: [
        celebrationsEnabledProvider.overrideWith((ref) => false),
        quizSessionProvider.overrideWith((ref) => notifier),
      ],
      child: MaterialApp(home: screen),
    ),
  );
  await tester.pumpAndSettle();
}

class _Seeded extends QuizSessionNotifier {
  _Seeded(QuizResult result, {bool instant = true}) : super(_Repo()) {
    state = QuizSessionState(
      phase: QuizPlayerPhase.result,
      result: result,
      instantFeedback: instant,
    );
  }
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  testWidgets('Start begins at once, without a second question', (
    tester,
  ) async {
    final repo = _Repo();
    await _pump(
      tester,
      const QuizIntroScreen(quizId: 'q1'),
      QuizSessionNotifier(repo),
    );

    await tester.tap(find.text('Start'));
    await tester.pumpAndSettle();

    expect(find.byType(AlertDialog), findsNothing);
    expect(repo.starts, 1);
  });

  testWidgets('result counts, and offers revision only after mistakes', (
    tester,
  ) async {
    await _pump(
      tester,
      const QuizResultScreen(quizId: 'q1'),
      _Seeded(_result(wrong: 1)),
    );
    expect(find.text('1 right'), findsOneWidget);
    expect(find.text('1 wrong'), findsOneWidget);
    expect(find.text('1 skipped'), findsOneWidget);
    expect(find.text('Revise mistakes'), findsOneWidget);

    await _pump(
      tester,
      const QuizResultScreen(quizId: 'q1'),
      _Seeded(_result(wrong: 0)),
    );
    expect(find.text('Revise mistakes'), findsNothing);
  });

  testWidgets('review can show only the wrong ones', (tester) async {
    await _pump(
      tester,
      const QuizReviewScreen(quizId: 'q1'),
      _Seeded(_result(wrong: 1)),
    );
    expect(find.text('Question right'), findsOneWidget);

    await tester.tap(find.text('Wrong'));
    await tester.pumpAndSettle();

    expect(find.text('Question wrong'), findsOneWidget);
    expect(find.text('Question right'), findsNothing);
  });
}
