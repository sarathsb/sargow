import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/devices/devices_screen.dart';

class _Fake implements DevicesApi {
  final removed = <String>[];
  bool fail = false;
  var rows = [
    DeviceSession(id: 'a', lastUsed: DateTime(2026, 12, 4), name: 'Android app', current: true),
    DeviceSession(id: 'b', lastUsed: DateTime(2026, 12, 1), name: 'Firefox', current: false),
  ];

  @override
  Future<List<DeviceSession>> list() async {
    if (fail) throw Exception('offline');
    return rows;
  }

  @override
  Future<void> signOut(String id) async {
    removed.add(id);
    rows = rows.where((r) => r.id != id).toList();
  }
}

Future<void> _open(WidgetTester tester, _Fake api) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        devicesApiProvider.overrideWithValue(api),
        appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
      ],
      child: const MaterialApp(home: DevicesScreen()),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('signs another device out, never this one', (tester) async {
    final api = _Fake();
    await _open(tester, api);
    expect(find.text('This device'), findsOneWidget);
    expect(find.text('Sign out'), findsOneWidget);
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    expect(api.removed, ['b']);
    expect(find.text('Firefox'), findsNothing);
  });

  testWidgets('shows an error with retry', (tester) async {
    final api = _Fake()..fail = true;
    await _open(tester, api);
    expect(find.text('Try again'), findsOneWidget);
    api.fail = false;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Firefox'), findsOneWidget);
  });
}
