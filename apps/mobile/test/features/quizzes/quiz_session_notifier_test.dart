import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/quizzes/application/quiz_session_notifier.dart';
import 'package:sargow/features/quizzes/data/quiz_models.dart';
import 'package:sargow/features/quizzes/data/quiz_repository.dart';

class _FakeQuizRepository implements QuizRepository {
  QuizStartPayload? startPayload;
  QuizResult? submitResult;
  QuizSummary? quiz;
  int submitCalls = 0;

  @override
  Future<QuizSummary?> fetchDaily({String? examId}) async => quiz;

  @override
  Future<QuizSummary> fetchQuiz(String quizId) async {
    return quiz ??
        QuizSummary(
          id: quizId,
          title: 'Sample',
          questionCount: 2,
          durationSec: 600,
        );
  }

  @override
  Future<QuizResult> fetchReview({
    required String quizId,
    required String attemptId,
  }) async {
    return submitResult!;
  }

  @override
  Future<QuizStartPayload> startQuiz(String quizId) async => startPayload!;

  final saved = <List<Map<String, dynamic>>>[];

  @override
  Future<void> saveProgress({
    required String quizId,
    required String attemptId,
    required List<Map<String, dynamic>> answers,
  }) async => saved.add(answers);

  @override
  Future<QuizResult> submitQuiz({
    required String quizId,
    required List<Map<String, dynamic>> answers,
  }) async {
    submitCalls += 1;
    return submitResult!;
  }

  @override
  Future<QuizSummary> fetchMock(String mockId) => fetchQuiz(mockId);

  @override
  Future<QuizStartPayload> startMock(String mockId) => startQuiz(mockId);

  @override
  Future<QuizResult> submitMock({
    required String mockId,
    required List<Map<String, dynamic>> answers,
  }) =>
      submitQuiz(quizId: mockId, answers: answers);

  @override
  Future<QuizResult> fetchMockReview({
    required String mockId,
    required String attemptId,
  }) =>
      fetchReview(quizId: mockId, attemptId: attemptId);
}

void main() {
  final questions = [
    QuizQuestion(
      id: 'q1',
      stem: 'Capital of Kerala?',
      type: 'MCQ',
      marks: 1,
      options: [
        QuizOption(id: '1', key: 'A', text: 'Kochi'),
        QuizOption(id: '2', key: 'B', text: 'Thiruvananthapuram'),
      ],
    ),
    QuizQuestion(
      id: 'q2',
      stem: '2 + 2?',
      type: 'MCQ',
      marks: 1,
      options: [
        QuizOption(id: '3', key: 'A', text: '3'),
        QuizOption(id: '4', key: 'B', text: '4'),
      ],
    ),
  ];

  test('selecting answers and mark-for-review preserves navigation state', () {
    final notifier = QuizSessionNotifier(_FakeQuizRepository());
    notifier.debugSetPlaying(
      quiz: QuizSummary(id: 'quiz-1', title: 'Daily', questionCount: 2),
      attempt: QuizAttempt(
        id: 'a1',
        status: 'IN_PROGRESS',
        startedAt: DateTime.now().toUtc(),
        durationSec: 120,
      ),
      questions: questions,
    );

    notifier.selectOption('B');
    expect(notifier.state.selectedKeys['q1'], ['B']);
    notifier.toggleMarkForReview();
    expect(notifier.state.isMarked('q1'), isTrue);
    notifier.next();
    expect(notifier.state.currentIndex, 1);
    notifier.previous();
    expect(notifier.state.currentIndex, 0);
    expect(notifier.state.selectedKeys['q1'], ['B']);
    expect(notifier.state.isMarked('q1'), isTrue);
  });

  test('choose, mark and skip are all saved, in order', () async {
    final repo = _FakeQuizRepository();
    final notifier = QuizSessionNotifier(repo);
    notifier.debugSetPlaying(
      quiz: QuizSummary(id: 'quiz-1', title: 'Daily', questionCount: 2),
      attempt: QuizAttempt(
        id: 'a1',
        status: 'IN_PROGRESS',
        startedAt: DateTime.now().toUtc(),
      ),
      questions: questions,
    );

    notifier.selectOption('A');
    notifier.toggleMarkForReview();
    notifier.skip();
    await pumpEventQueue();

    expect([for (final a in repo.saved) a.single['selectedKeys']], [
      ['A'],
      ['A'],
      <String>[],
    ]);
    expect(repo.saved.last.single['markedForReview'], isTrue);
  });

  test('skip clears current selection and moves forward', () {
    final notifier = QuizSessionNotifier(_FakeQuizRepository());
    notifier.debugSetPlaying(
      quiz: QuizSummary(id: 'quiz-1', title: 'Daily', questionCount: 2),
      attempt: QuizAttempt(
        id: 'a1',
        status: 'IN_PROGRESS',
        startedAt: DateTime.now().toUtc(),
      ),
      questions: questions,
      selectedKeys: {
        'q1': ['A'],
      },
    );
    notifier.skip();
    expect(notifier.state.selectedKeys['q1'], isEmpty);
    expect(notifier.state.currentIndex, 1);
  });

  test('submit ignores calls while a submission is already active', () async {
    final repo = _FakeQuizRepository()
      ..submitResult = QuizResult(
        attempt: QuizAttempt(
          id: 'a1',
          quizId: 'quiz-1',
          status: 'SUBMITTED',
          startedAt: DateTime.now().toUtc(),
          submittedAt: DateTime.now().toUtc(),
          score: 1,
          maxScore: 2,
          correctCount: 1,
        ),
        review: const [],
      );
    final notifier = QuizSessionNotifier(repo);
    notifier.debugSetPlaying(
      quiz: QuizSummary(id: 'quiz-1', title: 'Daily', questionCount: 2),
      attempt: QuizAttempt(
        id: 'a1',
        status: 'IN_PROGRESS',
        startedAt: DateTime.now().toUtc(),
      ),
      questions: questions,
      isSubmitting: true,
    );

    final blocked = await notifier.submit();
    expect(blocked, isFalse);
    expect(repo.submitCalls, 0);
  });

  test('startAttempt moves to result when backend auto-completed expired attempt',
      () async {
    final result = QuizResult(
      attempt: QuizAttempt(
        id: 'a1',
        quizId: 'quiz-1',
        status: 'AUTO_SUBMITTED',
        startedAt: DateTime.now().toUtc().subtract(const Duration(minutes: 20)),
        submittedAt: DateTime.now().toUtc(),
        score: 0,
        maxScore: 2,
      ),
      review: const [],
    );
    final repo = _FakeQuizRepository()
      ..quiz = QuizSummary(id: 'quiz-1', title: 'Daily', questionCount: 2)
      ..startPayload = QuizStartPayload(
        attempt: result.attempt,
        questions: const [],
        resumed: false,
        serverNow: DateTime.now().toUtc(),
        alreadyCompleted: result,
      );
    final notifier = QuizSessionNotifier(repo);
    await notifier.loadIntro('quiz-1');
    final ok = await notifier.startAttempt();
    expect(ok, isTrue);
    expect(notifier.state.phase, QuizPlayerPhase.result);
    expect(notifier.state.result?.attempt.status, 'AUTO_SUBMITTED');
  });
}
