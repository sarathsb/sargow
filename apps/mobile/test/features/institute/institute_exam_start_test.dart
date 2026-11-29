import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:sargow/core/org/org_context.dart';
import 'package:sargow/features/institute/data/institute_repository.dart';
import 'package:sargow/features/institute/presentation/institute_exams_screen.dart';
import 'package:sargow/features/quizzes/application/quiz_session_notifier.dart';
import 'package:sargow/features/quizzes/data/quiz_models.dart';
import 'package:sargow/features/quizzes/data/quiz_repository.dart';

/// What `POST /organizations/:orgId/scheduled-assessments/:id/start` returns.
/// The window closes five minutes from now, long before the paper's own hour.
Map<String, dynamic> _startResponse() {
  final now = DateTime.now().toUtc();
  return {
    'attempt': {
      'id': 'attempt-1',
      'quizId': 'quiz-1',
      'status': 'IN_PROGRESS',
      'startedAt': now.toIso8601String(),
      'durationSec': 3600,
    },
    'questions': [
      {
        'id': 'q1',
        'stem': {'en': 'Capital of Kerala?'},
        'type': 'MCQ',
        'marks': 1,
        'options': [
          {'id': '1', 'key': 'A', 'text': 'Kochi'},
          {'id': '2', 'key': 'B', 'text': 'Thiruvananthapuram'},
        ],
      },
    ],
    'savedAnswers': <Object>[],
    'endsAt': now.add(const Duration(minutes: 5)).toIso8601String(),
    'serverNow': now.toIso8601String(),
    'resumed': false,
  };
}

class _Quizzes implements QuizRepository {
  String? submittedAttemptId;

  @override
  Future<void> saveProgress({
    required String quizId,
    required String attemptId,
    required List<Map<String, dynamic>> answers,
    bool mock = false,
  }) async {}

  @override
  Future<QuizResult> submitQuiz({
    required String quizId,
    required List<Map<String, dynamic>> answers,
    String? attemptId,
  }) async {
    submittedAttemptId = attemptId;
    return QuizResult(
      attempt: QuizAttempt(
        id: 'attempt-1',
        status: 'SUBMITTED',
        startedAt: DateTime.now().toUtc(),
      ),
      review: const [],
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Institute implements InstituteRepository {
  @override
  Future<List<Map<String, dynamic>>> scheduledAssessments(String orgId) async =>
      [
        {
          'id': 'exam-1',
          'title': 'Unit test 1',
          'status': 'LIVE',
          'quiz': {'id': 'quiz-1'},
          'batch': {'name': 'Plus Two A'},
        },
      ];

  @override
  Future<Map<String, dynamic>> startAssessment(
    String orgId,
    String assessmentId,
  ) async => _startResponse();

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Org extends ActiveOrganizationNotifier {
  _Org() : super(const FlutterSecureStorage()) {
    state = 'org-1';
  }
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  test('an exam runs to the window end, without instant feedback', () async {
    final repo = _Quizzes();
    final notifier = QuizSessionNotifier(repo);
    addTearDown(notifier.dispose);

    notifier.openExam(
      quizId: 'quiz-1',
      title: 'Unit test 1',
      payload: QuizStartPayload.fromJson({
        ..._startResponse(),
        // Even if a server said otherwise.
        'instantFeedback': true,
      }),
    );

    expect(notifier.state.phase, QuizPlayerPhase.playing);
    expect(notifier.state.instantFeedback, isFalse);
    expect(notifier.state.remainingSec, inInclusiveRange(290, 300));

    notifier.selectOption('B');
    await notifier.submit();
    expect(repo.submittedAttemptId, 'attempt-1');
  });

  testWidgets('Open exam goes straight to the loaded player', (tester) async {
    final notifier = QuizSessionNotifier(_Quizzes());
    final router = GoRouter(
      routes: [
        GoRoute(path: '/', builder: (_, _) => const InstituteExamsScreen()),
        GoRoute(
          path: '/quiz/:quizId/play',
          builder: (_, state) =>
              Text('player ${state.pathParameters['quizId']}'),
        ),
      ],
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          activeOrganizationIdProvider.overrideWith((ref) => _Org()),
          instituteRepositoryProvider.overrideWithValue(_Institute()),
          quizSessionProvider.overrideWith((ref) => notifier),
        ],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Open exam'));
    await tester.pumpAndSettle();

    expect(find.text('player quiz-1'), findsOneWidget);
    expect(notifier.state.phase, QuizPlayerPhase.playing);
    expect(notifier.state.attempt?.id, 'attempt-1');
    expect(notifier.state.quiz?.title, 'Unit test 1');
    expect(notifier.state.questions, hasLength(1));

    // Stops the exam timer before the test ends.
    await tester.pumpWidget(const SizedBox());
  });
}
