import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/notification_prefs/data/push_prefs_api.dart';
import 'package:sargow/features/notification_prefs/presentation/notification_prefs_screen.dart';

class _FakePrefs implements PushPrefsApi {
  _FakePrefs(this.initial);
  final PushPrefs initial;
  final mutedSaves = <Set<String>>[];
  final quietSaves = <(int?, int?)>[];
  final emailSaves = <bool>[];
  Object? failure;

  @override
  Future<PushPrefs> load() async => initial;

  @override
  Future<void> saveMuted(Set<String> muted) async {
    if (failure != null) throw failure!;
    mutedSaves.add(muted);
  }

  @override
  Future<void> saveWeeklyEmailOptOut(bool optOut) async {
    if (failure != null) throw failure!;
    emailSaves.add(optOut);
  }

  @override
  Future<void> saveQuietHours(int? from, int? until) async {
    if (failure != null) throw failure!;
    quietSaves.add((from, until));
  }
}

Future<_FakePrefs> _open(WidgetTester tester, PushPrefs initial) async {
  final api = _FakePrefs(initial);
  // Tall enough that every tile is built.
  tester.view.physicalSize = const Size(800, 2400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        pushPrefsApiProvider.overrideWithValue(api),
        appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
      ],
      child: const MaterialApp(home: NotificationPrefsScreen()),
    ),
  );
  await tester.pumpAndSettle();
  return api;
}

bool _switchOn(WidgetTester tester, String key) =>
    tester.widget<SwitchListTile>(find.byKey(ValueKey(key))).value;

void main() {
  testWidgets('muting a category saves it', (tester) async {
    final api = await _open(tester, const PushPrefs());
    expect(_switchOn(tester, 'push-RESULT'), isTrue);
    await tester.tap(find.byKey(const ValueKey('push-RESULT')));
    await tester.pumpAndSettle();
    expect(api.mutedSaves.single, {'RESULT'});
    expect(_switchOn(tester, 'push-RESULT'), isFalse);
  });

  testWidgets('a failed save puts the switch back', (tester) async {
    final api = await _open(tester, const PushPrefs(muted: {'RESULT'}));
    api.failure = Exception('offline');
    await tester.tap(find.byKey(const ValueKey('push-RESULT')));
    await tester.pumpAndSettle();
    expect(_switchOn(tester, 'push-RESULT'), isFalse);
    expect(find.text('Not saved. Try again.'), findsOneWidget);
  });

  testWidgets('quiet hours turn on with 9 PM to 7 AM and off with nulls', (
    tester,
  ) async {
    final api = await _open(tester, const PushPrefs());
    await tester.ensureVisible(find.byKey(const ValueKey('quiet-hours')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('quiet-hours')));
    await tester.pumpAndSettle();
    expect(api.quietSaves.last, (21, 7));
    expect(find.textContaining('9 PM to 7 AM'), findsOneWidget);
    await tester.ensureVisible(find.byKey(const ValueKey('quiet-hours')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('quiet-hours')));
    await tester.pumpAndSettle();
    expect(api.quietSaves.last, (null, null));
  });

  testWidgets('turns the Sunday report email off and back on', (tester) async {
    final api = await _open(tester, const PushPrefs());
    await tester.tap(find.byKey(const ValueKey('weekly-email')));
    await tester.pumpAndSettle();
    expect(api.emailSaves, [true]);
    await tester.tap(find.byKey(const ValueKey('weekly-email')));
    await tester.pumpAndSettle();
    expect(api.emailSaves, [true, false]);
  });
}
