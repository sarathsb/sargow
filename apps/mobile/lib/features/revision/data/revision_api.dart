import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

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

  /// `years` with their counts, and up to 100 `questions` without answers.
  Future<Map<String, dynamic>> pastQuestions(
    String trackSlug,
    int? year,
  ) async {
    final res = await _api().get(
      '/questions/pyq/practice',
      query: {'trackSlug': trackSlug, 'year': ?year},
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

const _knownKey = 'vm_known_cards';

/// Cards the learner marked "Got it", kept on this device. They drop to the
/// end of the pile; the rest come first.
class KnownCardsNotifier extends StateNotifier<Set<String>> {
  KnownCardsNotifier() : super(const {}) {
    _load();
  }

  Future<void> _load() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_knownKey);
    if (raw == null || !mounted) return;
    try {
      state = {...(jsonDecode(raw) as List).cast<String>(), ...state};
    } catch (_) {
      await prefs.remove(_knownKey);
    }
  }

  Future<void> mark(String id, {required bool known}) async {
    state = known ? {...state, id} : ({...state}..remove(id));
    (await SharedPreferences.getInstance()).setString(
      _knownKey,
      jsonEncode(state.toList()),
    );
  }

  Future<void> clear() async {
    state = const {};
    (await SharedPreferences.getInstance()).remove(_knownKey);
  }
}

final knownCardsProvider =
    StateNotifierProvider<KnownCardsNotifier, Set<String>>(
      (ref) => KnownCardsNotifier(),
    );

/// Cards still to learn first, in their own order.
List<Map<String, dynamic>> unknownFirst(
  List<Map<String, dynamic>> cards,
  Set<String> known,
) => [
  ...cards.where((c) => !known.contains(c['id'])),
  ...cards.where((c) => known.contains(c['id'])),
];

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
