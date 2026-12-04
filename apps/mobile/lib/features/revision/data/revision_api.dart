import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

List<Map<String, dynamic>> _maps(Object? list) => [
  for (final e in (list as List?) ?? const [])
    Map<String, dynamic>.from(e as Map),
];

/// Revision cards and past question practice.
class RevisionApi {
  RevisionApi(this._api);

  final ApiClient Function() _api;

  Future<List<Map<String, dynamic>>> decks(
    String trackSlug,
    String kind,
  ) async => _maps(
    await _api().getList(
      '/revision-cards/decks',
      query: {'trackSlug': trackSlug, 'kind': kind},
    ),
  );

  Future<List<Map<String, dynamic>>> cards(String topicId, String kind) async =>
      _maps(
        await _api().getList(
          '/revision-cards',
          query: {'topicId': topicId, 'kind': kind},
        ),
      );

  /// Cards that have come back for another look, from any chapter.
  Future<List<Map<String, dynamic>>> due() async =>
      _maps(await _api().getList('/revision-cards/due'));

  Future<void> review(String id, {required bool known}) async {
    await _api().post('/revision-cards/$id/review', data: {'known': known});
  }

  /// Today's challenge quiz for an exam, or null.
  Future<Map<String, dynamic>?> challenge(String examId) async {
    final data = (await _api().get(
      '/quizzes/daily',
      query: {'examId': examId},
    ))['data'];
    return data is Map ? Map<String, dynamic>.from(data) : null;
  }

  /// `total`, `top` rows and `mine`.
  Future<Map<String, dynamic>> ranking(String quizId, String? district) async {
    final res = await _api().get(
      '/quizzes/$quizId/ranking',
      query: {'district': ?district},
    );
    return Map<String, dynamic>.from(res['data'] as Map);
  }

  /// `years` with their counts, and up to 100 `questions` without answers.
  Future<Map<String, dynamic>> pastQuestions(
    String trackSlug,
    int? year,
    String? topicId,
  ) async {
    final res = await _api().get(
      '/questions/pyq/practice',
      query: {'trackSlug': trackSlug, 'year': ?year, 'topicId': ?topicId},
    );
    return Map<String, dynamic>.from(res['data'] as Map);
  }

  Future<Map<String, dynamic>> check(String id, List<String> keys) async {
    final res = await _api().post(
      '/questions/pyq/$id/check',
      data: {'selectedKeys': keys},
    );
    return Map<String, dynamic>.from(res['data'] as Map);
  }
}

final revisionApiProvider = Provider<RevisionApi>(
  (ref) => RevisionApi(() => ref.read(apiClientProvider)),
);

/// Theory marks needed so that theory plus internal marks reach
/// [targetPercent] of the total. Above [theoryMax] means out of reach.
int theoryMarksNeeded({
  required int theoryMax,
  required int internalMax,
  required int internal,
  required int targetPercent,
}) {
  final needed = (targetPercent * (theoryMax + internalMax) / 100 - internal)
      .ceil();
  return needed < 0 ? 0 : needed;
}
