import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../learn/data/learn_repository.dart';

List<Map<String, dynamic>> _maps(Object? list) => [
  for (final e in (list as List?) ?? const [])
    Map<String, dynamic>.from(e as Map),
];

/// Exam papers, most asked chapters, current affairs, dates and sheets.
class ExamPrepApi {
  ExamPrepApi(this._api);

  final ApiClient Function() _api;

  Future<List<Map<String, dynamic>>> papers(String trackSlug) async {
    final res = await _api().get(
      '/mock-tests',
      query: {'paperType': 'ANY', 'examSlug': trackSlug, 'limit': 100},
    );
    return _maps((res['data'] as Map)['items']);
  }

  /// Papers to read as PDFs, all pages, newest year first.
  Future<List<Map<String, dynamic>>> pdfPapers(String trackSlug) async {
    final papers = <Map<String, dynamic>>[];
    for (var page = 1, pages = 1; page <= pages; page++) {
      final res = await _api().get(
        '/study-materials',
        query: {
          'kind': 'QUESTION_PAPER',
          'examSlug': trackSlug,
          'limit': 100,
          'page': page,
        },
      );
      final data = res['data'] as Map;
      papers.addAll(_maps(data['items']));
      pages = ((data['meta'] as Map)['totalPages'] as num).toInt();
    }
    return papers;
  }

  Future<List<Map<String, dynamic>>> mostAsked(String trackSlug) async => _maps(
    await _api().getList(
      '/questions/pyq/most-asked',
      query: {'trackSlug': trackSlug},
    ),
  );

  /// The newest current affairs quiz of the week, or null.
  Future<Map<String, dynamic>?> currentAffairs(String examId) async {
    final data = (await _api().get(
      '/quizzes/current-affairs',
      query: {'examId': examId},
    ))['data'];
    return data is Map ? Map<String, dynamic>.from(data) : null;
  }

  Future<List<Map<String, dynamic>>> formulaSheets(String examId) async {
    final res = await _api().get(
      '/study-materials',
      query: {'kind': 'FORMULA_SHEET', 'examId': examId, 'limit': 100},
    );
    return _maps((res['data'] as Map)['items']);
  }

  Future<List<Map<String, dynamic>>> notices(String? trackSlug) async => _maps(
    await _api().getList('/exam-notices', query: {'trackSlug': ?trackSlug}),
  );

  Future<void> follow(String noticeId, bool follow) async {
    final path = '/exam-notices/$noticeId/follow';
    if (follow) {
      await _api().post(path);
    } else {
      await _api().delete(path);
    }
  }

  /// How many tasks were put on the planner.
  Future<int> makeFinalPlan(String trackSlug) async {
    final res = await _api().post(
      '/me/coach/final-plan',
      data: {'trackSlug': trackSlug},
    );
    return ((res['data'] as Map)['added'] as num).toInt();
  }
}

final examPrepApiProvider = Provider<ExamPrepApi>(
  (ref) => ExamPrepApi(() => ref.read(apiClientProvider)),
);

/// Competitive exams, high school and Plus Two classes, to choose from.
final prepTracksProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
      ref.watch(sessionProvider);
      final repo = ref.watch(learnRepositoryProvider);
      return [
        ...await repo.examsForLevel('COMPETITIVE'),
        ...await repo.examsForLevel('HS'),
        ...await repo.examsForLevel('HSS'),
        ...await repo.examsForLevel('VHSE'),
      ];
    });

const _trackKey = 'vm_prep_track';
const _targetKey = 'vm_targets';

/// The exam the learner is preparing for, kept on this device.
class PrepTrackNotifier extends StateNotifier<String?> {
  PrepTrackNotifier() : super(null) {
    SharedPreferences.getInstance().then((prefs) {
      if (mounted) state ??= prefs.getString(_trackKey);
    });
  }

  Future<void> choose(String slug) async {
    state = slug;
    (await SharedPreferences.getInstance()).setString(_trackKey, slug);
  }

  Future<void> clear() async {
    state = null;
    (await SharedPreferences.getInstance()).remove(_trackKey);
  }
}

final prepTrackProvider = StateNotifierProvider<PrepTrackNotifier, String?>(
  (ref) => PrepTrackNotifier(),
);

/// Subject id to the percentage the learner aims for, kept on this device.
class TargetsNotifier extends StateNotifier<Map<String, int>> {
  TargetsNotifier() : super(const {}) {
    _load();
  }

  Future<void> _load() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_targetKey);
    if (raw == null || !mounted) return;
    try {
      state = {
        for (final e in (jsonDecode(raw) as Map).entries)
          e.key as String: (e.value as num).toInt(),
        ...state,
      };
    } catch (_) {
      await prefs.remove(_targetKey);
    }
  }

  Future<void> set(String subjectId, int percent) async {
    state = {...state, subjectId: percent};
    (await SharedPreferences.getInstance()).setString(
      _targetKey,
      jsonEncode(state),
    );
  }

  Future<void> clear() async {
    state = const {};
    (await SharedPreferences.getInstance()).remove(_targetKey);
  }
}

final targetsProvider =
    StateNotifierProvider<TargetsNotifier, Map<String, int>>(
      (ref) => TargetsNotifier(),
    );
