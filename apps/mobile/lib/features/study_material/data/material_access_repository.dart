import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import 'material_access.dart';

/// The material is premium and this user doesn't have premium.
class PremiumRequiredException implements Exception {
  const PremiumRequiredException();
}

class MaterialAccessRepository {
  MaterialAccessRepository({
    required this.api,
    required this.readToken,
    String? baseUrl,
  }) : _baseUrl = baseUrl ?? AppConfig.apiBaseUrl;

  final ApiClient api;
  final Future<String?> Function() readToken;
  final String _baseUrl;

  /// Asks the server how to open a material. It re-checks premium every time.
  Future<MaterialAccess> fetch(String id) async {
    try {
      final res = await api.get('/study-materials/$id/access');
      return MaterialAccess.fromJson(
        Map<String, dynamic>.from(res['data'] as Map),
      );
    } on DioException catch (e) {
      if (e.response?.statusCode == 403) {
        throw const PremiumRequiredException();
      }
      rethrow;
    }
  }

  String absoluteFileUrl(FileAccess access) {
    final url = access.url;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    final base = _baseUrl.endsWith('/')
        ? _baseUrl.substring(0, _baseUrl.length - 1)
        : _baseUrl;
    return url.startsWith('/') ? '$base$url' : '$base/$url';
  }

  /// Bearer token for API-served files only; signed URLs must not get it.
  Future<Map<String, String>> fileHeaders(FileAccess access) async {
    if (!access.requiresAuth) return const {};
    final token = await readToken();
    if (token == null || token.isEmpty) return const {};
    return {'Authorization': 'Bearer $token'};
  }
}

final materialAccessRepositoryProvider = Provider<MaterialAccessRepository>((
  ref,
) {
  final storage = ref.watch(secureStorageProvider);
  return MaterialAccessRepository(
    api: ref.watch(apiClientProvider),
    readToken: () => storage.read(key: kAccessTokenKey),
  );
});
