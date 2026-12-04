import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/network/auth_refresh_interceptor.dart';

/// Accepts only the token "new".
class _Server implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final ok = options.headers['Authorization'] == 'Bearer new';
    return ResponseBody.fromString(
      jsonEncode({'ok': ok}),
      ok ? 200 : 401,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  ({Dio dio, int Function() refreshes}) client(Future<String?> Function() result) {
    var count = 0;
    var token = 'old';
    final dio = Dio()..httpClientAdapter = _Server();
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          o.headers['Authorization'] = 'Bearer $token';
          h.next(o);
        },
      ),
    );
    dio.interceptors.add(
      AuthRefreshInterceptor(
        retry: dio.fetch,
        readAccessToken: () async => token,
        refresh: () async {
          count++;
          await Future<void>.delayed(const Duration(milliseconds: 10));
          final next = await result();
          if (next != null) token = next;
          return next;
        },
      ),
    );
    return (dio: dio, refreshes: () => count);
  }

  test('requests that fail together share one refresh and all succeed', () async {
    final c = client(() async => 'new');
    final results = await Future.wait([
      c.dio.get('http://api/a'),
      c.dio.get('http://api/b'),
      c.dio.get('http://api/c'),
    ]);
    expect(results.map((r) => r.statusCode), [200, 200, 200]);
    expect(c.refreshes(), 1);
  });

  test('a session that cannot be refreshed returns the 401', () async {
    final c = client(() async => null);
    await expectLater(
      c.dio.get('http://api/a'),
      throwsA(isA<DioException>().having((e) => e.response?.statusCode, 'status', 401)),
    );
  });

  test('a refreshed token that is still refused is not retried again', () async {
    final c = client(() async => 'wrong');
    await expectLater(c.dio.get('http://api/a'), throwsA(isA<DioException>()));
    expect(c.refreshes(), 1);
  });
}
