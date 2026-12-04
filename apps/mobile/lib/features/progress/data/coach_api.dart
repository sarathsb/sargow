import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';

/// The learner's own study suggestions, from `GET /me/coach`.
class CoachData {
  const CoachData({
    required this.focus,
    required this.forgotten,
    required this.subjects,
    required this.week,
  });

  final List<Map<String, dynamic>> focus;
  final List<Map<String, dynamic>> forgotten;
  final List<Map<String, dynamic>> subjects;
  final Map<String, dynamic> week;
}

class CoachApi {
  CoachApi(this._api);

  final ApiClient Function() _api;

  Future<CoachData> fetch() async {
    final data = (await _api().get('/me/coach'))['data'] as Map;
    List<Map<String, dynamic>> list(String key) => [
          for (final e in data[key] as List) Map<String, dynamic>.from(e as Map),
        ];
    return CoachData(
      focus: list('focus'),
      forgotten: list('forgotten'),
      subjects: list('subjects'),
      week: Map<String, dynamic>.from(data['week'] as Map),
    );
  }

  /// How many tasks were put on the planner.
  Future<int> makeWeekPlan() async {
    final res = await _api().post('/me/coach/week-plan');
    return ((res['data'] as Map)['added'] as num).toInt();
  }
}

final coachApiProvider = Provider<CoachApi>(
  (ref) => CoachApi(() => ref.read(apiClientProvider)),
);

/// Demo mode has no learner history, so no coach.
final coachEnabledProvider = Provider<bool>(
  (ref) => !ref.watch(sessionProvider).isDemo,
);

final coachProvider = FutureProvider.autoDispose<CoachData?>((ref) async {
  // Refetched when someone else signs in.
  ref.watch(sessionProvider);
  if (!ref.watch(coachEnabledProvider)) return null;
  return ref.watch(coachApiProvider).fetch();
});
