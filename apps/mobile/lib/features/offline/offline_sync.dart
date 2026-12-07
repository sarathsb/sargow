import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import '../quizzes/data/quiz_models.dart';
import 'offline_store.dart';

/// Why a download or a sync failed, in words for the learner.
class OfflineApiException implements Exception {
  OfflineApiException(this.message, {this.status});
  final String message;

  /// HTTP status; null when the request never reached the server.
  final int? status;

  /// No network: try again later. Anything else the server said is final.
  bool get retryable => status == null || status! >= 500 || status == 429;

  @override
  String toString() => message;
}

OfflineApiException _mapDio(DioException e) {
  final res = e.response;
  final data = res?.data;
  String? message;
  if (data is Map && data['error'] is Map) {
    message = (data['error'] as Map)['message']?.toString();
  }
  return OfflineApiException(
    message ?? (res == null ? 'No connection' : 'Request failed'),
    status: res?.statusCode,
  );
}

class OfflineQuizApi {
  OfflineQuizApi(this._api);
  final ApiClient _api;

  Future<Map<String, dynamic>> download(String quizId) async {
    try {
      final res = await _api.post('/quizzes/$quizId/offline', data: {});
      return Map<String, dynamic>.from(res['data'] as Map);
    } on DioException catch (e) {
      throw _mapDio(e);
    }
  }

  Future<QuizResult> submit(PendingSync item) async {
    try {
      final res = await _api.post(
        '/quizzes/offline/${item.packId}/submit',
        data: item.toRequest(),
      );
      return QuizResult.fromJson(Map<String, dynamic>.from(res['data'] as Map));
    } on DioException catch (e) {
      throw _mapDio(e);
    }
  }
}

final offlineQuizApiProvider = Provider<OfflineQuizApi>(
  (ref) => OfflineQuizApi(ref.watch(apiClientProvider)),
);

/// What one sync pass did.
class SyncReport {
  const SyncReport({this.synced = const {}, this.failed = 0, this.waiting = 0});

  /// Results by pack id, for the ones that reached the server.
  final Map<String, QuizResult> synced;

  /// Refused for good by the server (kept, with a reason, until removed).
  final int failed;

  /// Still waiting for a network.
  final int waiting;
}

/// Sends finished offline quizzes. The server makes each attempt once, so a
/// retry after a lost reply is safe.
class OfflineSync {
  OfflineSync(this._store, this._api);
  final OfflineStore _store;
  final OfflineQuizApi _api;

  Future<SyncReport>? _running;

  Future<SyncReport> syncAll() => _running ??= _run().whenComplete(() {
    _running = null;
  });

  Future<SyncReport> _run() async {
    final synced = <String, QuizResult>{};
    var failed = 0, waiting = 0;
    final queue = await _store.queue();
    for (var i = 0; i < queue.length; i++) {
      final item = queue[i];
      if (item.error != null) {
        failed++;
        continue;
      }
      try {
        final result = await _api.submit(item);
        synced[item.packId] = result;
        await _store.markSynced(
          OfflineScored(
            packId: item.packId,
            quizId: item.quizId,
            attemptId: result.attempt.id,
            title: item.title,
            markedAt: DateTime.now(),
            score: result.attempt.score,
            maxScore: result.attempt.maxScore,
          ),
        );
      } on OfflineApiException catch (e) {
        if (!e.retryable) {
          failed++;
          await _store.updateQueued(item.withError(e.message));
          continue;
        }
        waiting++;
        if (e.status == null) {
          // No network: the rest would fail the same way.
          waiting += queue.skip(i + 1).where((q) => q.error == null).length;
          failed += queue.skip(i + 1).where((q) => q.error != null).length;
          break;
        }
      }
    }
    return SyncReport(synced: synced, failed: failed, waiting: waiting);
  }
}

final offlineSyncProvider = Provider<OfflineSync>(
  (ref) => OfflineSync(
    ref.watch(offlineStoreProvider),
    ref.watch(offlineQuizApiProvider),
  ),
);
