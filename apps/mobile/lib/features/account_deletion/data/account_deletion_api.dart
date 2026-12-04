import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';

abstract class AccountDeletionApi {
  Future<void> sendCode();

  /// Returns when the account will be removed.
  Future<DateTime> request({String? password, String? code});

  /// Called during sign-in, before the tokens are stored.
  Future<void> cancel(String accessToken);
}

class _LiveAccountDeletionApi implements AccountDeletionApi {
  _LiveAccountDeletionApi(this._api);
  final ApiClient _api;

  @override
  Future<void> sendCode() => _api.post('/users/me/deletion/code');

  @override
  Future<DateTime> request({String? password, String? code}) async {
    final res = await _api.post(
      '/users/me/deletion',
      data: {'password': ?password, 'code': ?code},
    );
    return DateTime.parse((res['data'] as Map)['deleteAfter'] as String);
  }

  @override
  Future<void> cancel(String accessToken) => _api.delete(
        '/users/me/deletion',
        headers: {'Authorization': 'Bearer $accessToken'},
      );
}

final accountDeletionApiProvider = Provider<AccountDeletionApi>(
  (ref) => _LiveAccountDeletionApi(ref.watch(apiClientProvider)),
);

/// There is no account to delete in demo mode.
final accountDeletionEnabledProvider = Provider<bool>(
  (ref) => !ref.watch(sessionProvider).isDemo,
);
