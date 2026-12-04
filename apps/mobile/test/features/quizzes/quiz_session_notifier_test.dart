import 'dart:async';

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
  final savedAsMock = <bool>[];
  final checks = <List<String>>[];

  /// When set, checkAnswer waits for it; otherwise it answers at once.
  Completer<AnswerVerdict>? pending;
  bool failCheck = false;

  @override
  Future<AnswerVerdict> checkAnswer({
    required String quizId,
    required String attemptId,
    required String questionId,
    required List<String> selectedKeys,
  }) async {
    checks.add(selectedKeys);
    if (failCheck) throw QuizApiException('offline');
    if (pending != null) return pending!.future;
    return AnswerVerdict(
      questionId: questionId,
      correct: selectedKeys.join() == 'B',
      selectedKeys: selectedKeys,
      correctKeys: const ['B'],
      explanation: 'Because.',
    );
  }

  @override
  Future<void> saveProgress({
    required String quizId,
    required String attemptId,
    required List<Map<String, dynamic>> answers,
    bool mock = false,
  }) async {
    saved.add(answers);
    savedAsMock.add(mock);
  }

  @override
  Future<QuizResult> submitQuiz({
    required String quizId,
    required List<Map<String, dynamic>> answers,
    String? attemptId,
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
  }) => submitQuiz(quizId: mockId, answers: answers);

  @override
  Future<QuizResult> fetchMockReview({
    required String mockId,
    required String attemptId,
  }) => fetchReview(quizId: mockId, attemptId: attemptId);
}

void main() {
  group('resume hooks', () {
    final started = <String>[];
    final finished = <String>[];
    late _FakeQuizRepository repo;
    late QuizSessionNotifier notifier;

    QuizAttempt attempt(String status) => QuizAttempt(
      id: 'a1',
      status: status,
      startedAt: DateTime.now(),
      durationSec: 600,
    );

    setUp(() {
      started.clear();
      finished.clear();
      repo = _FakeQuizRepository()
        ..startPayload = QuizStartPayload(
          attempt: attempt('IN_PROGRESS'),
          questions: [
            QuizQuestion(
              id: 'q1',
              stem: 's',
              type: 'MCQ',
              marks: 1,
              options: const [],
            ),
          ],
          resumed: false,
          serverNow: DateTime.now(),
        )
        ..submitResult = QuizResult(
          attempt: attempt('SUBMITTED'),
          review: const [],
        );
      notifier = QuizSessionNotifier(
        repo,
        onStarted: (quiz) => started.add(quiz.id),
        onFinished: finished.add,
      );
      addTearDown(notifier.dispose);
    });

    test('a started quiz is reported, and again when submitted', () async {
      await notifier.loadIntro('qz1');
      await notifier.startAttempt();
      expect(started, ['qz1']);
      expect(finished, isEmpty);
      await notifier.submit(auto: true);
      expect(finished, ['qz1']);
    });

    test('mock tests and the daily quiz are not remembered', () async {
      await notifier.loadMockIntro('mock1');
      await notifier.startAttempt();
      await notifier.submit();
      repo.quiz = QuizSummary(id: 'daily1', title: 'Daily');
      await notifier.loadDailyIntro();
      await notifier.startAttempt();
      expect(started, isEmpty);
    });
  });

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
    notifier.selectOption('B');
    await pumpEventQueue();

    expect(
      [for (final a in repo.saved) a.single['selectedKeys']],
      [
        ['A'],
        ['A'],
        ['B'],
      ],
    );
    expect(repo.saved.last.single['markedForReview'], isTrue);
  });

  QuizSessionNotifier playing(
    _FakeQuizRepository repo, {
    bool instant = true,
    String type = 'MCQ',
    bool mock = false,
  }) {
    final notifier = QuizSessionNotifier(repo);
    notifier.debugSetPlaying(
      quiz: QuizSummary(id: 'quiz-1', title: 'Daily', questionCount: 2),
      attempt: QuizAttempt(
        id: 'a1',
        status: 'IN_PROGRESS',
        startedAt: DateTime.now().toUtc(),
      ),
      questions: [
        QuizQuestion(
          id: 'q1',
          stem: 'Pick',
          type: type,
          marks: 1,
          options: questions.first.options,
        ),
        questions.last,
      ],
      instantFeedback: instant,
      isMockAssessment: mock,
    );
    return notifier;
  }

  test('check locks the question and stores the verdict', () async {
    final notifier = playing(_FakeQuizRepository());
    notifier.selectOption('A');
    await notifier.check();

    expect(notifier.state.verdicts['q1']?.correct, isFalse);
    expect(notifier.state.isLocked('q1'), isTrue);
    notifier.selectOption('B');
    expect(notifier.state.selectedKeys['q1'], ['A']);
  });

  test('a multiple-correct question keeps several picks', () {
    final notifier = playing(_FakeQuizRepository(), type: 'MULTIPLE_CORRECT');
    notifier.selectOption('A');
    notifier.selectOption('B');
    expect(notifier.state.selectedKeys['q1'], ['A', 'B']);
    notifier.selectOption('A');
    expect(notifier.state.selectedKeys['q1'], ['B']);
  });

  test('a failed check keeps the pick and stays unlocked', () async {
    final repo = _FakeQuizRepository()..failCheck = true;
    final notifier = playing(repo);
    notifier.selectOption('A');
    await notifier.check();

    expect(notifier.state.checkError, isNotNull);
    expect(notifier.state.isLocked('q1'), isFalse);
    expect(notifier.state.selectedKeys['q1'], ['A']);
  });

  test('two quick checks send one request', () async {
    final repo = _FakeQuizRepository()..pending = Completer<AnswerVerdict>();
    final notifier = playing(repo);
    notifier.selectOption('B');
    final first = notifier.check();
    final second = notifier.check();
    await pumpEventQueue();
    repo.pending!.complete(
      AnswerVerdict(
        questionId: 'q1',
        correct: true,
        selectedKeys: const ['B'],
        correctKeys: const ['B'],
      ),
    );
    await Future.wait([first, second]);

    expect(repo.checks, hasLength(1));
  });

  test(
    'submitting while a check is pending ignores the late verdict',
    () async {
      final repo = _FakeQuizRepository()
        ..pending = Completer<AnswerVerdict>()
        ..submitResult = QuizResult(
          attempt: QuizAttempt(
            id: 'a1',
            status: 'SUBMITTED',
            startedAt: DateTime.now().toUtc(),
          ),
          review: const [],
        );
      final notifier = playing(repo);
      notifier.selectOption('B');
      final checking = notifier.check();
      await pumpEventQueue();
      await notifier.submit(auto: true);
      repo.pending!.complete(
        AnswerVerdict(
          questionId: 'q1',
          correct: true,
          selectedKeys: const ['B'],
          correctKeys: const ['B'],
        ),
      );
      await checking;

      expect(repo.submitCalls, 1);
      expect(notifier.state.phase, QuizPlayerPhase.result);
      expect(notifier.state.verdicts, isEmpty);
    },
  );

  test('exam style never checks, and a mock saves as a mock', () async {
    final repo = _FakeQuizRepository();
    final notifier = playing(repo, instant: false, mock: true);
    notifier.selectOption('A');
    await notifier.check();
    await pumpEventQueue();

    expect(repo.checks, isEmpty);
    expect(repo.savedAsMock, [true]);
  });

  test('resume restores verdicts and the feedback mode', () async {
    final repo = _FakeQuizRepository()
      ..quiz = QuizSummary(id: 'quiz-1', title: 'Daily', questionCount: 2)
      ..startPayload = QuizStartPayload.fromJson({
        'attempt': {
          'id': 'a1',
          'status': 'IN_PROGRESS',
          'startedAt': DateTime.now().toUtc().toIso8601String(),
        },
        'questions': [],
        'resumed': true,
        'instantFeedback': true,
        'savedAnswers': [
          {
            'questionId': 'q1',
            'selectedKeys': ['A'],
            'correct': false,
            'correctKeys': ['B'],
            'explanation': {'en': 'Because.'},
          },
          {
            'questionId': 'q2',
            'selectedKeys': ['A'],
          },
        ],
      });
    final notifier = QuizSessionNotifier(repo);
    await notifier.loadIntro('quiz-1');
    await notifier.startAttempt();

    expect(notifier.state.instantFeedback, isTrue);
    expect(notifier.state.isLocked('q1'), isTrue);
    expect(notifier.state.verdicts['q1']?.explanation, 'Because.');
    expect(notifier.state.isLocked('q2'), isFalse);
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

  test(
    'startAttempt moves to result when backend auto-completed expired attempt',
    () async {
      final result = QuizResult(
        attempt: QuizAttempt(
          id: 'a1',
          quizId: 'quiz-1',
          status: 'AUTO_SUBMITTED',
          startedAt: DateTime.now().toUtc().subtract(
            const Duration(minutes: 20),
          ),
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
    },
  );
}
