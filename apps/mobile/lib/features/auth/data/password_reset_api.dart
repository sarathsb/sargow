import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

abstract class PasswordResetApi {
  Future<void> requestCode(String email);
  Future<void> reset(String email, String code, String password);
}

class _LivePasswordResetApi implements PasswordResetApi {
  _LivePasswordResetApi(this._api);
  final ApiClient _api;

  @override
  Future<void> requestCode(String email) =>
      _api.post('/auth/password/forgot', data: {'email': email});

  @override
  Future<void> reset(String email, String code, String password) => _api.post(
        '/auth/password/reset',
        data: {'email': email, 'code': code, 'password': password},
      );
}

final passwordResetApiProvider = Provider<PasswordResetApi>(
  (ref) => _LivePasswordResetApi(ref.watch(apiClientProvider)),
);
