import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

/// Push kinds a learner may turn off (FR-NTF-01). Must match the API's
/// MUTABLE_PUSH_KINDS. Muted kinds still arrive in the in-app inbox.
const kMutablePushKinds = [
  'EXAM_REMINDER',
  'RESULT',
  'ANNOUNCEMENT',
  'ATTENDANCE',
  'FEE_REMINDER',
  'LIVE_CLASS',
  'GENERAL',
];

class PushPrefs {
  const PushPrefs({
    this.muted = const {},
    this.quietFromHour,
    this.quietUntilHour,
    this.weeklyEmailOptOut = false,
  });

  final Set<String> muted;

  /// A parent who turned the Sunday report email off.
  final bool weeklyEmailOptOut;
  final int? quietFromHour;
  final int? quietUntilHour;

  bool get quietOn =>
      quietFromHour != null &&
      quietUntilHour != null &&
      quietFromHour != quietUntilHour;

  factory PushPrefs.fromJson(Map<String, dynamic> json) => PushPrefs(
    muted: {
      for (final k in (json['mutedPushKinds'] as List? ?? const []))
        k.toString(),
    },
    quietFromHour: (json['quietFromHour'] as num?)?.toInt(),
    quietUntilHour: (json['quietUntilHour'] as num?)?.toInt(),
    weeklyEmailOptOut: json['weeklyEmailOptOut'] == true,
  );
}

abstract class PushPrefsApi {
  Future<PushPrefs> load();
  Future<void> saveMuted(Set<String> muted);

  /// Both null turns quiet hours off.
  Future<void> saveQuietHours(int? from, int? until);

  Future<void> saveWeeklyEmailOptOut(bool optOut);
}

class _LivePushPrefsApi implements PushPrefsApi {
  _LivePushPrefsApi(this._api);
  final ApiClient _api;

  @override
  Future<PushPrefs> load() async {
    final res = await _api.get('/users/me/preferences');
    return PushPrefs.fromJson(Map<String, dynamic>.from(res['data'] as Map));
  }

  @override
  Future<void> saveMuted(Set<String> muted) => _api.patch(
    '/users/me/preferences',
    data: {'mutedPushKinds': muted.toList()},
  );

  @override
  Future<void> saveQuietHours(int? from, int? until) => _api.patch(
    '/users/me/preferences',
    data: {'quietFromHour': from, 'quietUntilHour': until},
  );

  @override
  Future<void> saveWeeklyEmailOptOut(bool optOut) =>
      _api.patch('/users/me/preferences', data: {'weeklyEmailOptOut': optOut});
}

final pushPrefsApiProvider = Provider<PushPrefsApi>(
  (ref) => _LivePushPrefsApi(ref.watch(apiClientProvider)),
);
