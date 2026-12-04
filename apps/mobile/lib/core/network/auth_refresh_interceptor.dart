import 'package:dio/dio.dart';

/// Answers a 401 by refreshing the session once and sending the request again.
///
/// Requests that fail together share one refresh: refresh tokens rotate, so two refreshes at once
/// would end the session, and a request that does not wait would show the learner an error.
class AuthRefreshInterceptor extends Interceptor {
  AuthRefreshInterceptor({
    required this.retry,
    required this.readAccessToken,
    required this.refresh,
  });

  /// Sends a request again through the same client.
  final Future<Response<dynamic>> Function(RequestOptions request) retry;
  final Future<String?> Function() readAccessToken;

  /// The new access token, or null when the session is over. Throws when it could not be checked
  /// (no network), which keeps the session.
  final Future<String?> Function() refresh;

  static const _retried = 'authRetried';
  Future<String?>? _refreshing;

  @override
  Future<void> onError(DioException err, ErrorInterceptorHandler handler) async {
    final request = err.requestOptions;
    if (err.response?.statusCode != 401 || request.extra[_retried] == true) {
      handler.next(err);
      return;
    }
    try {
      final stored = await readAccessToken();
      final sent = request.headers['Authorization'];
      // Another request may already have refreshed while this one was in flight.
      final token = sent != null && stored != null && sent != 'Bearer $stored'
          ? stored
          : await (_refreshing ??= refresh().whenComplete(() => _refreshing = null));
      if (token == null) {
        handler.next(err);
        return;
      }
      request.headers['Authorization'] = 'Bearer $token';
      request.extra[_retried] = true;
      handler.resolve(await retry(request));
    } on DioException catch (e) {
      handler.next(e);
    } catch (_) {
      handler.next(err);
    }
  }
}
