import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/session/session_provider.dart';
import '../../learn/data/learn_repository.dart';
import '../data/quiz_models.dart';
import '../data/quiz_repository.dart';

enum QuizPlayerPhase { idle, intro, playing, submitting, result, review }

class QuizSessionState {
  const QuizSessionState({
    this.phase = QuizPlayerPhase.idle,
    this.quiz,
    this.attempt,
    this.questions = const [],
    this.selectedKeys = const {},
    this.markedForReview = const {},
    this.currentIndex = 0,
    this.remainingSec,
    this.result,
    this.errorMessage,
    this.isPremiumBlocked = false,
    this.requiresAuth = false,
    this.isLoading = false,
    this.isSubmitting = false,
    this.isMockAssessment = false,
    this.instantFeedback = false,
    this.verdicts = const {},
    this.isChecking = false,
    this.checkError,
  });

  /// The learner may check each answer. False for mocks and exam papers.
  final bool instantFeedback;
  final Map<String, AnswerVerdict> verdicts;
  final bool isChecking;
  final String? checkError;

  bool isLocked(String questionId) => verdicts.containsKey(questionId);

  final QuizPlayerPhase phase;
  final QuizSummary? quiz;
  final QuizAttempt? attempt;
  final List<QuizQuestion> questions;
  final Map<String, List<String>> selectedKeys;
  final Set<String> markedForReview;
  final int currentIndex;
  final int? remainingSec;
  final QuizResult? result;
  final String? errorMessage;
  final bool isPremiumBlocked;
  final bool requiresAuth;
  final bool isLoading;
  final bool isSubmitting;
  final bool isMockAssessment;

  QuizQuestion? get currentQuestion => questions.isEmpty
      ? null
      : questions[currentIndex.clamp(0, questions.length - 1)];

  int get answeredCount =>
      selectedKeys.values.where((keys) => keys.isNotEmpty).length;

  bool isAnswered(String questionId) =>
      (selectedKeys[questionId] ?? const []).isNotEmpty;

  bool isMarked(String questionId) => markedForReview.contains(questionId);

  QuizSessionState copyWith({
    QuizPlayerPhase? phase,
    QuizSummary? quiz,
    QuizAttempt? attempt,
    List<QuizQuestion>? questions,
    Map<String, List<String>>? selectedKeys,
    Set<String>? markedForReview,
    int? currentIndex,
    int? remainingSec,
    QuizResult? result,
    String? errorMessage,
    bool clearError = false,
    bool? isPremiumBlocked,
    bool? requiresAuth,
    bool? isLoading,
    bool? isSubmitting,
    bool? isMockAssessment,
    bool? instantFeedback,
    Map<String, AnswerVerdict>? verdicts,
    bool? isChecking,
    String? checkError,
  }) {
    return QuizSessionState(
      instantFeedback: instantFeedback ?? this.instantFeedback,
      verdicts: verdicts ?? this.verdicts,
      isChecking: isChecking ?? this.isChecking,
      // Cleared whenever the screen moves on, like errorMessage.
      checkError: clearError ? null : (checkError ?? this.checkError),
      phase: phase ?? this.phase,
      quiz: quiz ?? this.quiz,
      attempt: attempt ?? this.attempt,
      questions: questions ?? this.questions,
      selectedKeys: selectedKeys ?? this.selectedKeys,
      markedForReview: markedForReview ?? this.markedForReview,
      currentIndex: currentIndex ?? this.currentIndex,
      remainingSec: remainingSec ?? this.remainingSec,
      result: result ?? this.result,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      isPremiumBlocked: isPremiumBlocked ?? this.isPremiumBlocked,
      requiresAuth: requiresAuth ?? this.requiresAuth,
      isLoading: isLoading ?? this.isLoading,
      isSubmitting: isSubmitting ?? this.isSubmitting,
      isMockAssessment: isMockAssessment ?? this.isMockAssessment,
    );
  }
}

class QuizSessionNotifier extends StateNotifier<QuizSessionState> {
  QuizSessionNotifier(this._repository, {this.onStarted, this.onFinished})
    : super(const QuizSessionState());

  /// A quiz the learner can come back to has started.
  final void Function(QuizSummary quiz)? onStarted;

  /// That quiz was submitted, so there is nothing left to resume.
  final void Function(String quizId)? onFinished;

  /// The daily quiz changes every day, so it is never offered again.
  bool _daily = false;

  final QuizRepository _repository;
  Timer? _timer;
  DateTime? _endsAt;

  Future<void> loadIntro(String quizId) async {
    _daily = false;
    state = state.copyWith(
      isLoading: true,
      clearError: true,
      phase: QuizPlayerPhase.intro,
      isPremiumBlocked: false,
      requiresAuth: false,
      isMockAssessment: false,
    );
    try {
      final quiz = await _repository.fetchQuiz(quizId);
      state = state.copyWith(
        quiz: quiz,
        isLoading: false,
        phase: QuizPlayerPhase.intro,
        isMockAssessment: false,
      );
    } on QuizApiException catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: e.message,
        requiresAuth: e.message.toLowerCase().contains('sign in'),
      );
    } catch (_) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'We could not read this quiz. Please try again.',
      );
    }
  }

  Future<void> loadMockIntro(String mockId) async {
    state = state.copyWith(
      isLoading: true,
      clearError: true,
      phase: QuizPlayerPhase.intro,
      isPremiumBlocked: false,
      requiresAuth: false,
      isMockAssessment: true,
    );
    try {
      final quiz = await _repository.fetchMock(mockId);
      state = state.copyWith(
        quiz: quiz,
        isLoading: false,
        phase: QuizPlayerPhase.intro,
        isMockAssessment: true,
      );
    } on QuizApiException catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: e.message,
        requiresAuth: e.message.toLowerCase().contains('sign in'),
        isPremiumBlocked: e.message.toLowerCase().contains('premium'),
      );
    } catch (_) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'We could not read this quiz. Please try again.',
      );
    }
  }

  Future<void> loadDailyIntro() async {
    _daily = true;
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final quiz = await _repository.fetchDaily();
      if (quiz == null) {
        state = state.copyWith(
          isLoading: false,
          errorMessage: 'No daily quiz is available right now.',
          phase: QuizPlayerPhase.idle,
        );
        return;
      }
      state = state.copyWith(
        quiz: quiz,
        isLoading: false,
        phase: QuizPlayerPhase.intro,
      );
    } on QuizApiException catch (e) {
      state = state.copyWith(isLoading: false, errorMessage: e.message);
    } catch (_) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'We could not read this quiz. Please try again.',
      );
    }
  }

  Future<bool> startAttempt() async {
    final quiz = state.quiz;
    if (quiz == null) return false;
    state = state.copyWith(
      isLoading: true,
      clearError: true,
      isPremiumBlocked: false,
      requiresAuth: false,
    );
    try {
      final payload = state.isMockAssessment
          ? await _repository.startMock(quiz.id)
          : await _repository.startQuiz(quiz.id);
      // Before _open: a deadline already passed submits from inside it.
      if (payload.alreadyCompleted != null) {
        onFinished?.call(quiz.id);
      } else if (!state.isMockAssessment && !_daily && !quiz.isDaily) {
        onStarted?.call(quiz);
      }
      _open(payload);
      return true;
    } on QuizApiException catch (e) {
      final premium = e.message.toLowerCase().contains('premium');
      final auth = e.message.toLowerCase().contains('sign in');
      state = state.copyWith(
        isLoading: false,
        errorMessage: e.message,
        isPremiumBlocked: premium,
        requiresAuth: auth,
      );
      return false;
    } catch (_) {
      // A bad response must not leave the button stuck on "Starting…".
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Could not start this quiz. Please try again.',
      );
      return false;
    }
  }

  /// Loads an attempt the institute exam route has already started, so the
  /// player opens straight on it. Nothing from an earlier quiz is kept.
  void openExam({
    required String quizId,
    required String title,
    required QuizStartPayload payload,
  }) {
    _stopTimer();
    state = QuizSessionState(
      quiz: QuizSummary(
        id: quizId,
        title: title,
        durationSec: payload.attempt.durationSec,
        questionCount: payload.questions.length,
      ),
    );
    _open(payload, examPaper: true);
  }

  void _open(QuizStartPayload payload, {bool examPaper = false}) {
    if (payload.alreadyCompleted != null) {
      _stopTimer();
      state = state.copyWith(
        isLoading: false,
        attempt: payload.alreadyCompleted!.attempt,
        result: payload.alreadyCompleted,
        phase: QuizPlayerPhase.result,
      );
      return;
    }

    state = state.copyWith(
      isLoading: false,
      attempt: payload.attempt,
      questions: payload.questions,
      // Resume at the first question still unanswered.
      currentIndex: payload.questions
          .indexWhere((q) => payload.savedAnswers[q.id]?.isNotEmpty != true)
          .clamp(0, payload.questions.length),
      selectedKeys: payload.savedAnswers,
      markedForReview: payload.markedForReview,
      instantFeedback: !examPaper && payload.instantFeedback,
      verdicts: examPaper ? const {} : payload.verdicts,
      isChecking: false,
      phase: QuizPlayerPhase.playing,
    );
    // Last, so that a deadline already passed submits the loaded attempt.
    _configureTimer(payload);
  }

  void selectOption(String optionKey) {
    final question = state.currentQuestion;
    if (question == null || state.isSubmitting || state.isChecking) return;
    if (state.isLocked(question.id)) return;
    final picked = state.selectedKeys[question.id] ?? const <String>[];
    final List<String> keys;
    if (question.type == 'MULTIPLE_CORRECT') {
      keys = picked.contains(optionKey)
          ? ([...picked]..remove(optionKey))
          : [...picked, optionKey];
      keys.sort();
    } else {
      keys = [optionKey];
    }
    final next = Map<String, List<String>>.from(state.selectedKeys);
    next[question.id] = keys;
    state = state.copyWith(selectedKeys: next, clearError: true);
    _keep(question.id);
  }

  Timer? _typedSave;

  /// A typed answer (NUMERIC, FILL_BLANK) travels as the only "key".
  /// Saved after a short pause, so not on every keystroke.
  void typeAnswer(String text) {
    final question = state.currentQuestion;
    if (question == null || state.isSubmitting || state.isChecking) return;
    if (state.isLocked(question.id)) return;
    final value = text.length > maxTypedAnswerLength
        ? text.substring(0, maxTypedAnswerLength)
        : text;
    final next = Map<String, List<String>>.from(state.selectedKeys);
    next[question.id] = value.trim().isEmpty ? const [] : [value];
    state = state.copyWith(selectedKeys: next, clearError: true);
    _typedSave?.cancel();
    _typedSave = Timer(const Duration(milliseconds: 700), () {
      if (mounted) _keep(question.id);
    });
  }

  /// Asks the server whether the picked answer is right. Locks it.
  Future<void> check() async {
    final quiz = state.quiz;
    final attempt = state.attempt;
    final question = state.currentQuestion;
    if (quiz == null || attempt == null || question == null) return;
    if (!state.instantFeedback || state.isChecking || state.isSubmitting) {
      return;
    }
    if (state.isLocked(question.id) || !state.isAnswered(question.id)) return;
    final keys = state.selectedKeys[question.id]!;
    _typedSave?.cancel();
    state = state.copyWith(isChecking: true, clearError: true);

    bool stale() =>
        !mounted ||
        state.attempt?.id != attempt.id ||
        state.phase != QuizPlayerPhase.playing;
    try {
      // After the earlier saves, so none of them lands on top of the lock.
      await _saving;
      final verdict = await _repository.checkAnswer(
        quizId: quiz.id,
        attemptId: attempt.id,
        questionId: question.id,
        selectedKeys: keys,
      );
      if (stale()) return;
      state = state.copyWith(
        isChecking: false,
        verdicts: {...state.verdicts, question.id: verdict},
        selectedKeys: {
          ...state.selectedKeys,
          question.id: verdict.selectedKeys,
        },
      );
    } catch (_) {
      if (stale()) return;
      state = state.copyWith(
        isChecking: false,
        checkError: 'Could not check. Your answer is kept.',
      );
    }
  }

  Future<void> _saving = Future.value();

  /// Best effort: a failed save never interrupts the quiz, and submit sends
  /// every answer again.
  void _keep(String questionId) {
    final quiz = state.quiz;
    final attempt = state.attempt;
    if (quiz == null || attempt == null) return;
    final mock = state.isMockAssessment;
    // Taken now: the quiz may have moved on by the time the request goes.
    final answer = {
      'questionId': questionId,
      'selectedKeys': state.selectedKeys[questionId] ?? const <String>[],
      'markedForReview': state.markedForReview.contains(questionId),
    };
    // One at a time, so an older choice can never overwrite a newer one.
    _saving = _saving
        .then(
          (_) => _repository.saveProgress(
            quizId: quiz.id,
            attemptId: attempt.id,
            answers: [answer],
            mock: mock,
          ),
        )
        .catchError((Object _) {});
  }

  void toggleMarkForReview() {
    final question = state.currentQuestion;
    if (question == null || state.isSubmitting) return;
    final next = Set<String>.from(state.markedForReview);
    if (next.contains(question.id)) {
      next.remove(question.id);
    } else {
      next.add(question.id);
    }
    state = state.copyWith(markedForReview: next);
    _keep(question.id);
  }

  void goToIndex(int index) {
    if (index < 0 || index >= state.questions.length || state.isSubmitting) {
      return;
    }
    state = state.copyWith(currentIndex: index, clearError: true);
  }

  void next() => goToIndex(state.currentIndex + 1);
  void previous() => goToIndex(state.currentIndex - 1);

  Future<bool> submit({bool auto = false}) async {
    final quiz = state.quiz;
    final attempt = state.attempt;
    if (quiz == null || attempt == null || state.isSubmitting) return false;
    // Submit sends every answer, typed ones included.
    _typedSave?.cancel();

    state = state.copyWith(
      isSubmitting: true,
      isChecking: false,
      phase: QuizPlayerPhase.submitting,
      clearError: true,
    );

    final answers = state.questions
        .map(
          (q) => {
            'questionId': q.id,
            'selectedKeys': state.selectedKeys[q.id] ?? <String>[],
            'markedForReview': state.markedForReview.contains(q.id),
          },
        )
        .toList();

    try {
      final result = state.isMockAssessment
          ? await _repository.submitMock(mockId: quiz.id, answers: answers)
          : await _repository.submitQuiz(
              quizId: quiz.id,
              attemptId: attempt.id,
              answers: answers,
            );
      onFinished?.call(quiz.id);
      _stopTimer();
      state = state.copyWith(
        isSubmitting: false,
        result: result,
        attempt: result.attempt,
        phase: QuizPlayerPhase.result,
      );
      return true;
    } on QuizApiException catch (e) {
      state = state.copyWith(
        isSubmitting: false,
        phase: QuizPlayerPhase.playing,
        errorMessage: auto
            ? 'Time is up, but submission failed. Open the question grid to try again.'
            : e.message,
        requiresAuth: e.message.toLowerCase().contains('sign in'),
      );
      return false;
    } catch (_) {
      state = state.copyWith(
        isSubmitting: false,
        phase: QuizPlayerPhase.playing,
        errorMessage:
            'Could not read the result. Open the question grid to try again.',
      );
      return false;
    }
  }

  void openReview() {
    if (state.result == null) return;
    state = state.copyWith(phase: QuizPlayerPhase.review, currentIndex: 0);
  }

  void backToResult() {
    state = state.copyWith(phase: QuizPlayerPhase.result);
  }

  void resetToIntro() {
    _stopTimer();
    final quiz = state.quiz;
    state = QuizSessionState(
      phase: QuizPlayerPhase.intro,
      quiz: quiz,
      isMockAssessment: state.isMockAssessment,
    );
  }

  /// A quiz played offline was scored on sync: show it on the result screen.
  void showSyncedResult(QuizSummary quiz, QuizResult result) {
    _timer?.cancel();
    _daily = false;
    state = QuizSessionState(
      phase: QuizPlayerPhase.result,
      quiz: quiz,
      result: result,
    );
  }

  @visibleForTesting
  void debugSetPlaying({
    required QuizSummary quiz,
    required QuizAttempt attempt,
    required List<QuizQuestion> questions,
    Map<String, List<String>> selectedKeys = const {},
    Set<String> markedForReview = const {},
    int currentIndex = 0,
    bool isSubmitting = false,
    bool instantFeedback = false,
    bool isMockAssessment = false,
    Map<String, AnswerVerdict> verdicts = const {},
  }) {
    state = QuizSessionState(
      instantFeedback: instantFeedback,
      isMockAssessment: isMockAssessment,
      verdicts: verdicts,
      phase: QuizPlayerPhase.playing,
      quiz: quiz,
      attempt: attempt,
      questions: questions,
      selectedKeys: selectedKeys,
      markedForReview: markedForReview,
      currentIndex: currentIndex,
      isSubmitting: isSubmitting,
    );
  }

  void _configureTimer(QuizStartPayload payload) {
    _stopTimer();
    final attempt = payload.attempt;
    final durationSec = attempt.durationSec;
    final deadline =
        payload.endsAt?.toUtc() ??
        (durationSec == null || durationSec <= 0
            ? null
            : attempt.startedAt.toUtc().add(Duration(seconds: durationSec)));
    if (deadline == null) {
      state = state.copyWith(remainingSec: null);
      return;
    }
    final clockSkewMs = payload.serverNow
        .difference(DateTime.now().toUtc())
        .inMilliseconds;
    _endsAt = deadline.subtract(Duration(milliseconds: clockSkewMs));
    _tick();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
  }

  void _tick() {
    if (_endsAt == null) return;
    final remaining = _endsAt!.difference(DateTime.now()).inSeconds;
    if (remaining <= 0) {
      state = state.copyWith(remainingSec: 0);
      _stopTimer();
      if (!state.isSubmitting && state.phase == QuizPlayerPhase.playing) {
        unawaited(submit(auto: true));
      }
      return;
    }
    state = state.copyWith(remainingSec: remaining);
  }

  void _stopTimer() {
    _timer?.cancel();
    _timer = null;
  }

  @override
  void dispose() {
    _stopTimer();
    _typedSave?.cancel();
    super.dispose();
  }
}

final quizSessionProvider =
    StateNotifierProvider<QuizSessionNotifier, QuizSessionState>(
      (ref) => QuizSessionNotifier(
        ref.watch(quizRepositoryProvider),
        onStarted: (quiz) {
          if (ref.read(sessionProvider).isDemo) return;
          unawaited(
            ref
                .read(lastItemProvider.notifier)
                .remember(
                  LastItem(
                    kind: LastKind.quiz,
                    id: quiz.id,
                    title: quiz.title,
                    subject: '',
                  ),
                ),
          );
        },
        onFinished: (quizId) =>
            unawaited(ref.read(lastItemProvider.notifier).quizFinished(quizId)),
      ),
    );
