import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/maintenance/maintenance.dart';

DioException _error(int status, Object? body) {
  final options = RequestOptions(path: '/x');
  return DioException.badResponse(
    statusCode: status,
    requestOptions: options,
    response: Response(requestOptions: options, statusCode: status, data: body),
  );
}

void main() {
  test('reads only a 503 MAINTENANCE reply', () {
    final body = {
      'error': {'code': 'MAINTENANCE', 'message': 'Back at 5'},
    };
    expect(maintenanceMessage(_error(503, body)), 'Back at 5');
    expect(maintenanceMessage(_error(500, body)), isNull);
    expect(maintenanceMessage(_error(503, 'Service Unavailable')), isNull);
  });

  Future<void> open(WidgetTester tester, Future<Maintenance> Function() check) =>
      tester.pumpWidget(
        ProviderScope(
          overrides: [
            maintenanceCheckProvider.overrideWithValue(check),
            maintenanceProvider.overrideWith((ref) => 'Back at 5'),
            appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
          ],
          child: const MaterialApp(
            home: MaintenanceGate(child: Text('app content')),
          ),
        ),
      );

  testWidgets('covers the app and keeps it while still on', (tester) async {
    await open(
      tester,
      () async => const Maintenance(enabled: true, en: 'Until 6'),
    );
    expect(find.text('Back at 5'), findsOneWidget);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Until 6'), findsOneWidget);
  });

  testWidgets('returns to the app once it is over', (tester) async {
    await open(tester, () async => const Maintenance(enabled: false, en: ''));
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('app content'), findsOneWidget);
    expect(find.text('Try again'), findsNothing);
  });

  testWidgets('stays put when the check fails', (tester) async {
    await open(tester, () async => throw _error(500, null));
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Back at 5'), findsOneWidget);
  });
}
