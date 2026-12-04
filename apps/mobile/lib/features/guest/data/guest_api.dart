import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

/// The public daily set: no account needed, and the server stores nothing.
class GuestApi {
  GuestApi(this._api);

  final ApiClient _api;

  Future<Map<String, dynamic>> daily() async {
    final res = await _api.get('/public/daily');
    return Map<String, dynamic>.from(res['data'] as Map);
  }

  Future<Map<String, dynamic>> check(String id, Map<String, List<String>> answers) async {
    final res = await _api.post(
      '/public/daily/$id/check',
      data: {
        'answers': [
          for (final e in answers.entries) {'questionId': e.key, 'selectedKeys': e.value},
        ],
      },
    );
    return Map<String, dynamic>.from(res['data'] as Map);
  }
}

final guestApiProvider = Provider<GuestApi>((ref) => GuestApi(ref.read(apiClientProvider)));
