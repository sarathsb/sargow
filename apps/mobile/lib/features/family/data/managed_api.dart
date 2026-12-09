import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

/// A child profile run by a parent (FR-AUTH-06).
class ManagedChild {
  const ManagedChild({required this.id, required this.name, this.birthYear});

  factory ManagedChild.fromJson(Map<String, dynamic> json) => ManagedChild(
    id: json['id'] as String,
    name: json['name'] as String? ?? '',
    birthYear: (json['birthYear'] as num?)?.toInt(),
  );

  final String id;
  final String name;
  final int? birthYear;
}

/// New tokens after a profile switch.
class ProfileTokens {
  const ProfileTokens({required this.accessToken, required this.refreshToken});

  factory ProfileTokens.fromJson(Map<String, dynamic> json) => ProfileTokens(
    accessToken: json['accessToken'] as String,
    refreshToken: json['refreshToken'] as String,
  );

  final String accessToken;
  final String refreshToken;
}

class PinStatus {
  const PinStatus({this.isSet = false, this.lockedMinutes = 0});

  final bool isSet;
  final int lockedMinutes;
}

class ManagedApi {
  ManagedApi(this._api);
  final ApiClient _api;

  Map<String, dynamic> _map(Map<String, dynamic> res) =>
      Map<String, dynamic>.from(res['data'] as Map? ?? const {});

  Future<List<ManagedChild>> list() async => [
    for (final raw in await _api.getList('/family/managed-children'))
      ManagedChild.fromJson(Map<String, dynamic>.from(raw as Map)),
  ];

  Future<ManagedChild> create({
    required String name,
    required int birthYear,
    required String consentVersion,
  }) async => ManagedChild.fromJson(
    _map(
      await _api.post(
        '/family/managed-children',
        data: {
          'name': name,
          'birthYear': birthYear,
          'consentVersion': consentVersion,
        },
      ),
    ),
  );

  Future<void> remove(String id) => _api.delete('/family/managed-children/$id');

  Future<PinStatus> pinStatus() async {
    final m = _map(await _api.get('/family/pin'));
    return PinStatus(
      isSet: m['set'] as bool? ?? false,
      lockedMinutes: (m['lockedMinutes'] as num?)?.toInt() ?? 0,
    );
  }

  /// A change proves itself with the current PIN, or the account password
  /// when the PIN is forgotten.
  Future<void> setPin(String pin, {String? currentPin, String? password}) =>
      _api.put(
        '/family/pin',
        data: {'pin': pin, 'currentPin': ?currentPin, 'password': ?password},
      );

  /// Parent session in, child session out. The server ends the parent's.
  Future<ProfileTokens> enter(String childId) async => ProfileTokens.fromJson(
    _map(await _api.post('/family/managed-children/$childId/switch')),
  );

  /// Child session in, parent session out, if the parent PIN is right.
  Future<ProfileTokens> leave(String pin) async => ProfileTokens.fromJson(
    _map(await _api.post('/family/managed/leave', data: {'pin': pin})),
  );
}

final managedApiProvider = Provider<ManagedApi>(
  (ref) => ManagedApi(ref.watch(apiClientProvider)),
);
