import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';
import 'quiz_models.dart';

class QuizApiException implements Exception {
  QuizApiException(this.message, {this.code});
  final String message;
  final String? code;

  @override
  String toString() => message;
}

abstract class QuizRepository {
  Future<QuizSummary?> fetchDaily({String? examId});
  Future<QuizSummary> fetchQuiz(String quizId);
  Future<QuizStartPayload> startQuiz(String quizId);

  /// Keeps answers on the server so the quiz can be picked up later.
  Future<void> saveProgress({
    required String quizId,
    required String attemptId,
    required List<Map<String, dynamic>> answers,
    bool mock = false,
  });

  /// Checks one answer; the server locks it.
  Future<AnswerVerdict> checkAnswer({
    required String quizId,
    required String attemptId,
    required String questionId,
    required List<String> selectedKeys,
  });

  Future<QuizResult> submitQuiz({
    required String quizId,
    required List<Map<String, dynamic>> answers,
    String? attemptId,
  });
  Future<QuizResult> fetchReview({
    required String quizId,
    required String attemptId,
  });

  Future<QuizSummary> fetchMock(String mockId);
  Future<QuizStartPayload> startMock(String mockId);
  Future<QuizResult> submitMock({
    required String mockId,
    required List<Map<String, dynamic>> answers,
  });
  Future<QuizResult> fetchMockReview({
    required String mockId,
    required String attemptId,
  });
}

class ApiQuizRepository implements QuizRepository {
  ApiQuizRepository(this._api);
  final ApiClient _api;

  @override
  Future<QuizSummary?> fetchDaily({String? examId}) async {
    try {
      final res = await _api.get(
        '/quizzes/daily',
        query: examId == null ? null : {'examId': examId},
      );
      final data = res['data'];
      if (data == null) return null;
      return QuizSummary.fromJson(Map<String, dynamic>.from(data as Map));
    } on DioException catch (e) {
      throw QuizApiException(_mapDio(e));
    }
  }

  @override
  Future<QuizSummary> fetchQuiz(String quizId) async {
    try {
      final res = await _api.get('/quizzes/$quizId');
      final data = res['data'];
      if (data == null) {
        throw QuizApiException('Quiz not found');
      }
      return QuizSummary.fromJson(Map<String, dynamic>.from(data as Map));
    } on DioException catch (e) {
      throw QuizApiException(_mapDio(e), code: _code(e));
    }
  }

  @override
  Future<QuizStartPayload> startQuiz(String quizId) async {
    try {
      final res = await _api.post('/quizzes/$quizId/start');
      final data = res['data'];
      if (data is! Map) {
        throw QuizApiException('Unable to start quiz');
      }
      return QuizStartPayload.fromJson(Map<String, dynamic>.from(data));
    } on DioException catch (e) {
      throw QuizApiException(_mapDio(e), code: _code(e));
    }
  }

  @override
  Future<void> saveProgress({
    required String quizId,
    required String attemptId,
    required List<Map<String, dynamic>> answers,
    bool mock = false,
  }) async {
    await _api.post(
      '/${mock ? 'mock-tests' : 'quizzes'}/$quizId/progress',
      data: {'attemptId': attemptId, 'answers': answers},
    );
  }

  @override
  Future<AnswerVerdict> checkAnswer({
    required String quizId,
    required String attemptId,
    required String questionId,
    required List<String> selectedKeys,
  }) async {
    try {
      final res = await _api.post(
        '/quizzes/$quizId/check',
        data: {
          'attemptId': attemptId,
          'questionId': questionId,
          'selectedKeys': selectedKeys,
        },
      );
      final data = res['data'];
      if (data is! Map) {
        throw QuizApiException('Unable to check the answer');
      }
      return AnswerVerdict.fromJson(Map<String, dynamic>.from(data));
    } on DioException catch (e) {
      throw QuizApiException(_mapDio(e), code: _code(e));
    }
  }

  @override
  Future<QuizResult> submitQuiz({
    required String quizId,
    required List<Map<String, dynamic>> answers,
    String? attemptId,
  }) async {
    try {
      final res = await _api.post(
        '/quizzes/$quizId/submit',
        // Without the id the server cannot find an exam attempt.
        data: {'attemptId': ?attemptId, 'answers': answers},
      );
      final data = res['data'];
      if (data is! Map) {
        throw QuizApiException('Unable to submit quiz');
      }
      return QuizResult.fromJson(Map<String, dynamic>.from(data));
    } on DioException catch (e) {
      throw QuizApiException(_mapDio(e), code: _code(e));
    }
  }

  @override
  Future<QuizResult> fetchReview({
    required String quizId,
    required String attemptId,
  }) async {
    try {
      final res = await _api.get('/quizzes/$quizId/attempts/$attemptId/review');
      final data = res['data'];
      if (data is! Map) {
        throw QuizApiException('Unable to load review');
      }
      return QuizResult.fromJson(Map<String, dynamic>.from(data));
    } on DioException catch (e) {
      throw QuizApiException(_mapDio(e), code: _code(e));
    }
  }

  @override
  Future<QuizSummary> fetchMock(String mockId) async {
    try {
      final res = await _api.get('/mock-tests/$mockId');
      final data = res['data'];
      if (data == null) throw QuizApiException('Mock test not found');
      return QuizSummary.fromJson(Map<String, dynamic>.from(data as Map));
    } on DioException catch (e) {
      throw QuizApiException(_mapDio(e), code: _code(e));
    }
  }

  @override
  Future<QuizStartPayload> startMock(String mockId) async {
    try {
      final res = await _api.post('/mock-tests/$mockId/start');
      final data = res['data'];
      if (data is! Map) throw QuizApiException('Unable to start mock test');
      return QuizStartPayload.fromJson(Map<String, dynamic>.from(data));
    } on DioException catch (e) {
      throw QuizApiException(_mapDio(e), code: _code(e));
    }
  }

  @override
  Future<QuizResult> submitMock({
    required String mockId,
    required List<Map<String, dynamic>> answers,
  }) async {
    try {
      final res = await _api.post(
        '/mock-tests/$mockId/submit',
        data: {'answers': answers},
      );
      final data = res['data'];
      if (data is! Map) throw QuizApiException('Unable to submit mock test');
      return QuizResult.fromJson(Map<String, dynamic>.from(data));
    } on DioException catch (e) {
      throw QuizApiException(_mapDio(e), code: _code(e));
    }
  }

  @override
  Future<QuizResult> fetchMockReview({
    required String mockId,
    required String attemptId,
  }) async {
    try {
      final res =
          await _api.get('/mock-tests/$mockId/attempts/$attemptId/review');
      final data = res['data'];
      if (data is! Map) throw QuizApiException('Unable to load review');
      return QuizResult.fromJson(Map<String, dynamic>.from(data));
    } on DioException catch (e) {
      throw QuizApiException(_mapDio(e), code: _code(e));
    }
  }

  String? _code(DioException e) {
    final data = e.response?.data;
    if (data is Map && data['error'] is Map) {
      return (data['error'] as Map)['code']?.toString();
    }
    return null;
  }

  String _mapDio(DioException e) {
    if (e.type == DioExceptionType.connectionError ||
        e.type == DioExceptionType.connectionTimeout ||
        e.type == DioExceptionType.receiveTimeout ||
        e.type == DioExceptionType.sendTimeout) {
      return 'Network problem. Check your connection and try again.';
    }
    final data = e.response?.data;
    if (data is Map && data['error'] is Map) {
      final message = (data['error'] as Map)['message']?.toString();
      if (message != null && message.isNotEmpty) {
        if (message.toLowerCase().contains('premium')) {
          return 'This quiz requires a premium subscription.';
        }
        if (message.toLowerCase().contains('unauthorized') ||
            e.response?.statusCode == 401) {
          return 'Please sign in again to continue.';
        }
        return message;
      }
    }
    if (e.response?.statusCode == 401) {
      return 'Please sign in again to continue.';
    }
    if (e.response?.statusCode == 404) {
      return 'Quiz or attempt not found.';
    }
    return 'Something went wrong. Please try again.';
  }
}

final quizRepositoryProvider = Provider<QuizRepository>((ref) {
  return ApiQuizRepository(ref.watch(apiClientProvider));
});
