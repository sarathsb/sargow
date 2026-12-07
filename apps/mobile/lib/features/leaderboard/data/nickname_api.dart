import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

/// The name shown on leaderboards for under-18s.
abstract class NicknameApi {
  Future<String> load();

  /// An empty string clears it.
  Future<void> save(String nickname);

  /// The chosen preset avatar id, or null.
  Future<String?> loadAvatar();

  /// Null clears it.
  Future<void> saveAvatar(String? avatar);
}

class _LiveNicknameApi implements NicknameApi {
  _LiveNicknameApi(this._api);
  final ApiClient _api;

  @override
  Future<String> load() async {
    final res = await _api.get('/users/me/preferences');
    return (res['data'] as Map)['leaderboardNickname']?.toString() ?? '';
  }

  @override
  Future<void> save(String nickname) => _api.patch(
    '/users/me/preferences',
    data: {'leaderboardNickname': nickname},
  );

  @override
  Future<String?> loadAvatar() async {
    final res = await _api.get('/users/me/preferences');
    return (res['data'] as Map)['avatar']?.toString();
  }

  @override
  Future<void> saveAvatar(String? avatar) =>
      _api.patch('/users/me/preferences', data: {'avatar': avatar});
}

final nicknameApiProvider = Provider<NicknameApi>(
  (ref) => _LiveNicknameApi(ref.watch(apiClientProvider)),
);
