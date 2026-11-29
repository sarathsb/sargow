// Regressions found by the chaos run: shell duplication, endless quiz spinner,
// HTML replies and unreadable maps.
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/config/app_router.dart';
import 'package:sargow/core/network/api_client.dart';
import 'package:sargow/core/session/session_provider.dart';
import 'package:sargow/core/ui/async_state_view.dart';
import 'package:sargow/features/quizzes/application/quiz_session_notifier.dart';
import 'package:sargow/main.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _Reply implements HttpClientAdapter {
  _Reply(this.body);
  final String body;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(options, stream, cancel) async =>
      ResponseBody.fromString(
        body,
        200,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      );
}

Dio _dio(String body) =>
    Dio(BaseOptions(baseUrl: 'http://test'))..httpClientAdapter = _Reply(body);

void main() {
  testWidgets('opening a quiz from a chapter builds one tab shell', (
    tester,
  ) async {
    FlutterSecureStorage.setMockInitialValues({
      kAccessTokenKey: 'demo',
      kRefreshTokenKey: 'demo',
      kPresentationModeKey: '1',
    });
    SharedPreferences.setMockInitialValues({});
    final c = ProviderContainer();
    addTearDown(c.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(container: c, child: const SargowApp()),
    );
    Future<void> settle() async {
      for (var i = 0; i < 6; i++) {
        await tester.pump(const Duration(milliseconds: 200));
      }
    }

    await settle();
    c.read(routerProvider).push('/chapter/psc/t1');
    await settle();
    c.read(routerProvider).push('/quiz/q1');
    await settle();
    expect(tester.takeException(), isNull);

    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 90));
  });

  for (final data in ['"surprise"', '[]', '{}']) {
    test('a quiz payload of $data ends in an error, not a spinner', () async {
      final c = ProviderContainer(
        overrides: [dioProvider.overrideWithValue(_dio('{"data":$data}'))],
      );
      addTearDown(c.dispose);
      await c.read(quizSessionProvider.notifier).loadIntro('q1');
      final state = c.read(quizSessionProvider);
      expect(state.isLoading, isFalse);
      expect(state.errorMessage, isNotNull);
    });
  }

  test('an HTML reply is a DioException', () async {
    await expectLater(
      ApiClient(_dio('<html></html>')).get('/x'),
      throwsA(isA<DioException>()),
    );
  });

  testWidgets('VmGuard shows a retry message for unreadable data', (
    tester,
  ) async {
    final broken = <String, dynamic>{};
    await tester.pumpWidget(
      MaterialApp(
        home: VmGuard(
          onRetry: () {},
          builder: () => Text(broken['title'] as String),
        ),
      ),
    );
    expect(find.text('Retry'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
