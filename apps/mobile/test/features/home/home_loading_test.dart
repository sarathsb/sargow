import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/network/api_client.dart';
import 'package:sargow/core/ui/loading.dart';
import 'package:sargow/features/home/presentation/home_dashboard_screen.dart';
import 'package:sargow/features/notifications/data/notifications_repository.dart';
import 'package:sargow/features/today/application/today_provider.dart';
import 'package:sargow/features/today/data/today_api.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _Api implements ApiClient {
  int homeCalls = 0;

  @override
  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, dynamic>? query,
    Map<String, dynamic>? headers,
  }) {
    if (path != '/home') return Completer<Map<String, dynamic>>().future;
    // The first load answers; a refresh stays in flight.
    return ++homeCalls == 1
        ? Future.value({
            'data': {
              'learner': {'displayName': 'Anu'},
            },
          })
        : Completer<Map<String, dynamic>>().future;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => Completer<Never>().future;
}

class _Notifications implements NotificationsRepository {
  @override
  Future<void> ensureDeviceRegistered() async {}

  @override
  Future<int> unreadCount() async => 0;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
  });

  Future<(_Api, int Function())> pump(WidgetTester tester) async {
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final api = _Api();
    var todayLoads = 0;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          apiClientProvider.overrideWithValue(api),
          notificationsRepositoryProvider.overrideWithValue(_Notifications()),
          todayProvider.overrideWith((ref) {
            todayLoads++;
            return Completer<TodayData>().future;
          }),
        ],
        child: const MaterialApp(home: HomeDashboardScreen()),
      ),
    );
    for (var i = 0; i < 5; i++) {
      await tester.pump(const Duration(milliseconds: 300));
    }
    return (api, () => todayLoads);
  }

  testWidgets('scrolling away and back does not load the top again', (
    tester,
  ) async {
    final (_, todayLoads) = await pump(tester);
    expect(find.text('Anu'), findsOneWidget);
    final before = todayLoads();

    final page = find.byType(Scrollable).first;
    await tester.drag(page, const Offset(0, -2000));
    await tester.pump(const Duration(seconds: 1));
    await tester.drag(page, const Offset(0, 2000));
    await tester.pump(const Duration(seconds: 1));

    expect(todayLoads(), before);
  });

  testWidgets('pull to refresh keeps the page on screen', (tester) async {
    final (api, _) = await pump(tester);

    await tester.fling(find.byType(Scrollable).first, const Offset(0, 400), 900);
    for (var i = 0; i < 6; i++) {
      await tester.pump(const Duration(milliseconds: 300));
    }

    expect(api.homeCalls, 2);
    expect(find.byType(VmLoading), findsNothing);
    expect(find.text('Anu'), findsOneWidget);
  });
}
