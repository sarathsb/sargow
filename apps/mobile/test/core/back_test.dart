import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/config/app_router.dart';
import 'package:sargow/core/navigation/back_rules.dart';
import 'package:sargow/core/session/session_provider.dart';
import 'package:sargow/main.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  test('every page leads towards its dashboard', () {
    String? p(String path, [String dashboard = '/home']) =>
        parentRoute(path, dashboard: dashboard);

    expect(p('/home'), isNull);
    expect(p('/learn'), '/home');
    expect(p('/learn/level/HS'), '/learn');
    expect(p('/quiz'), '/home');
    expect(p('/quiz/q1'), '/quiz');
    expect(p('/quiz/q1/result'), '/quiz');
    expect(p('/mock-test/m1'), '/mock');
    expect(p('/classes/live/x'), '/classes');
    expect(p('/institute/fees'), '/institute');
    expect(p('/settings'), '/home');
    expect(p('/home', '/parent'), '/parent');
    expect(p('/parent', '/parent'), isNull);
    expect(p('/teach-today', '/teach-today'), isNull);
    expect(p('/register'), '/login');
    expect(p('/login'), isNull);
    expect(p('/onboarding'), isNull);
  });

  testWidgets('the app closes only from the dashboard, on a second press', (
    tester,
  ) async {
    var exits = 0;
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
      SystemChannels.platform,
      (call) async {
        if (call.method == 'SystemNavigator.pop') exits++;
        return null;
      },
    );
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

    Future<void> back() async {
      await tester.binding.handlePopRoute();
      await settle();
    }

    String location() =>
        c.read(routerProvider).routerDelegate.currentConfiguration.uri.path;

    await settle();
    // A tab goes home.
    c.read(routerProvider).go('/learn');
    await settle();
    await back();
    expect(location(), '/home');

    // A page opened with nothing underneath (a notification) goes up.
    c.read(routerProvider).go('/settings');
    await settle();
    await back();
    expect(location(), '/home');
    expect(exits, 0);

    // An open dialog closes first.
    showDialog<void>(
      context: tester.element(find.byType(Scaffold).first),
      builder: (_) => const AlertDialog(title: Text('Open')),
    );
    await settle();
    await back();
    expect(find.text('Open'), findsNothing);
    expect(exits, 0);

    // The dashboard warns, then closes.
    await back();
    expect(find.text('Press back again to exit'), findsOneWidget);
    expect(exits, 0);
    await back();
    expect(exits, 1);

    // The warning expires.
    await tester.pump(const Duration(seconds: 5));
    await back();
    expect(exits, 1);

    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 90));
  });
}
