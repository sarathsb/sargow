import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../config/app_config.dart';
import '../org/org_context.dart';
import '../session/session_provider.dart';

final secureStorageProvider = Provider<FlutterSecureStorage>((ref) {
  return const FlutterSecureStorage();
});

final dioProvider = Provider<Dio>((ref) {
  final storage = ref.watch(secureStorageProvider);
  final orgId = ref.watch(activeOrganizationIdProvider);
  final dio = Dio(
    BaseOptions(
      baseUrl: AppConfig.apiBaseUrl,
      connectTimeout: const Duration(seconds: 15),
      receiveTimeout: const Duration(seconds: 20),
      headers: {'Content-Type': 'application/json'},
    ),
  );

  var refreshing = false;

  Future<void> clearSession() async {
    await ref.read(sessionProvider.notifier).signOut();
  }

  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (options, handler) async {
        final demo = await storage.read(key: kPresentationModeKey);
        if (demo == '1') {
          // Demo sessions must not hit production APIs with fake bearer tokens.
          handler.reject(
            DioException(
              requestOptions: options,
              type: DioExceptionType.cancel,
              error: 'DEMO_MODE',
              message: 'Demo mode — use DemoRepository',
            ),
          );
          return;
        }
        final token = await storage.read(key: kAccessTokenKey);
        if (token != null && token.isNotEmpty) {
          options.headers['Authorization'] = 'Bearer $token';
        }
        final headerOrg = options.headers['X-Organization-Id'];
        if (headerOrg == null && orgId != null && orgId.isNotEmpty) {
          options.headers['X-Organization-Id'] = orgId;
        }
        handler.next(options);
      },
      onError: (error, handler) async {
        if (error.response?.statusCode != 401 || refreshing) {
          handler.next(error);
          return;
        }
        final refresh = await storage.read(key: kRefreshTokenKey);
        if (refresh == null || refresh.isEmpty || refresh.startsWith('demo')) {
          await clearSession();
          handler.next(error);
          return;
        }
        refreshing = true;
        try {
          final refreshDio = Dio(
            BaseOptions(baseUrl: AppConfig.apiBaseUrl),
          );
          final res = await refreshDio.post(
            '/auth/refresh',
            data: {'refreshToken': refresh},
          );
          final body = Map<String, dynamic>.from(res.data as Map);
          final data = Map<String, dynamic>.from(body['data'] as Map? ?? {});
          final access = data['accessToken'] as String?;
          final nextRefresh = data['refreshToken'] as String?;
          if (access == null) {
            await clearSession();
            handler.next(error);
            return;
          }
          await storage.write(key: kAccessTokenKey, value: access);
          if (nextRefresh != null) {
            await storage.write(key: kRefreshTokenKey, value: nextRefresh);
          }
          final req = error.requestOptions;
          req.headers['Authorization'] = 'Bearer $access';
          final clone = await dio.fetch(req);
          handler.resolve(clone);
        } catch (_) {
          await clearSession();
          handler.next(error);
        } finally {
          refreshing = false;
        }
      },
    ),
  );

  return dio;
});

class ApiClient {
  ApiClient(this._dio);
  final Dio _dio;

  Map<String, dynamic> _json(Response<dynamic> res) {
    final data = res.data;
    if (data is Map) return Map<String, dynamic>.from(data);
    throw DioException.badResponse(
      statusCode: res.statusCode ?? 0,
      requestOptions: res.requestOptions,
      response: res,
    );
  }

  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, dynamic>? query,
    Map<String, dynamic>? headers,
  }) async {
    final res = await _dio.get(
      path,
      queryParameters: query,
      options: headers == null ? null : Options(headers: headers),
    );
    return _json(res);
  }

  Future<List<dynamic>> getList(
    String path, {
    Map<String, dynamic>? query,
  }) async {
    final res = await _dio.get(path, queryParameters: query);
    final body = _json(res);
    final data = body['data'];
    if (data is List) return data;
    return const [];
  }

  Future<Map<String, dynamic>> post(
    String path, {
    Object? data,
    Map<String, dynamic>? headers,
  }) async {
    final res = await _dio.post(
      path,
      data: data,
      options: headers == null ? null : Options(headers: headers),
    );
    return _json(res);
  }

  Future<Map<String, dynamic>> put(String path, {Object? data}) async {
    final res = await _dio.put(path, data: data);
    return _json(res);
  }

  Future<Map<String, dynamic>> patch(String path, {Object? data}) async {
    final res = await _dio.patch(path, data: data);
    return _json(res);
  }

  Future<Map<String, dynamic>> delete(
    String path, {
    Map<String, dynamic>? query,
    Object? data,
  }) async {
    final res = await _dio.delete(path, queryParameters: query, data: data);
    return Map<String, dynamic>.from(res.data as Map? ?? {});
  }
}

final apiClientProvider = Provider<ApiClient>((ref) {
  return ApiClient(ref.watch(dioProvider));
});
