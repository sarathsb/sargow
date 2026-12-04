import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sargow/features/care/care_settings.dart';
import 'package:sargow/features/care/eye_break_gate.dart';
import 'package:sargow/features/care/eye_care.dart';

Future<ProviderContainer> containerWith(Map<String, Object> stored) async {
  SharedPreferences.setMockInitialValues(stored);
  final c = ProviderContainer();
  addTearDown(c.dispose);
  c.read(eyeCareProvider); // starts loading
  await Future<void>.delayed(Duration.zero);
  await Future<void>.delayed(Duration.zero);
  return c;
}

void main() {
  group('evening is 6 PM to 6 AM India time', () {
    test('boundaries, whatever zone the phone is in', () {
      expect(isEveningIst(DateTime.utc(2026, 11, 25, 12, 29)), isFalse); // 17:59
      expect(isEveningIst(DateTime.utc(2026, 11, 25, 12, 30)), isTrue); // 18:00
      expect(isEveningIst(DateTime.utc(2026, 11, 25, 0, 29)), isTrue); // 05:59
      expect(isEveningIst(DateTime.utc(2026, 11, 25, 0, 30)), isFalse); // 06:00
    });

    test('the tint follows the mode', () {
      final noon = DateTime.utc(2026, 11, 25, 6); // 11:30 IST
      final night = DateTime.utc(2026, 11, 25, 16); // 21:30 IST
      const off = EyeCare(mode: EyeCareMode.off);
      const auto = EyeCare();
      const on = EyeCare(mode: EyeCareMode.on);
      expect(eyeCareTintOn(off, night), isFalse);
      expect(eyeCareTintOn(auto, noon), isFalse);
      expect(eyeCareTintOn(auto, night), isTrue);
      expect(eyeCareTintOn(on, noon), isTrue);
    });
  });

  group('saved choices', () {
    test('defaults: evenings only, normal size, breaks on', () async {
      final c = await containerWith({});
      final care = c.read(eyeCareProvider);
      expect((care.mode, care.textScale, care.breaks), (EyeCareMode.auto, 1.0, true));
    });

    test('are loaded, and ignore junk', () async {
      final c = await containerWith({
        'care_eye_mode': 'on',
        'care_text_scale': 1.3,
        'care_eye_breaks': false,
      });
      final care = c.read(eyeCareProvider);
      expect((care.mode, care.textScale, care.breaks), (EyeCareMode.on, 1.3, false));
      final bad = await containerWith({'care_eye_mode': 'purple', 'care_text_scale': 9.0});
      expect(bad.read(eyeCareProvider).mode, EyeCareMode.auto);
      expect(bad.read(eyeCareProvider).textScale, 1.0);
    });

    test('a change is remembered next time', () async {
      final c = await containerWith({});
      c.read(eyeCareProvider.notifier).setMode(EyeCareMode.off);
      c.read(eyeCareProvider.notifier).setTextScale(1.15);
      await Future<void>.delayed(Duration.zero);
      await Future<void>.delayed(Duration.zero);
      final prefs = await SharedPreferences.getInstance();
      final again = ProviderContainer();
      addTearDown(again.dispose);
      again.read(eyeCareProvider);
      await Future<void>.delayed(Duration.zero);
      await Future<void>.delayed(Duration.zero);
      expect(prefs.getString('care_eye_mode'), 'off');
      expect(again.read(eyeCareProvider).textScale, 1.15);
    });
  });

  group('EyeCareShell', () {
    Widget host(DateTime now, Map<String, Object> stored) {
      SharedPreferences.setMockInitialValues(stored);
      return ProviderScope(
        key: UniqueKey(),
        child: MaterialApp(
          home: EyeCareShell(
            now: now,
            child: Builder(
              builder: (context) => Text(
                'scale ${MediaQuery.of(context).textScaler.scale(10)}',
              ),
            ),
          ),
        ),
      );
    }

    testWidgets('text size and tint are applied', (tester) async {
      await tester.pumpWidget(
        host(DateTime.utc(2026, 11, 25, 6), {'care_eye_mode': 'on', 'care_text_scale': 1.3}),
      );
      await tester.pumpAndSettle();
      expect(find.byType(ColorFiltered), findsOneWidget);
      expect(find.text('scale 13.0'), findsOneWidget);
    });

    testWidgets('off at noon in auto mode: no tint, normal size', (tester) async {
      await tester.pumpWidget(host(DateTime.utc(2026, 11, 25, 6), {}));
      await tester.pumpAndSettle();
      expect(find.byType(ColorFiltered), findsNothing);
      expect(find.text('scale 10.0'), findsOneWidget);
    });
  });

  group('EyeBreakGate', () {
    Widget gate({Map<String, Object> stored = const {}}) {
      FlutterSecureStorage.setMockInitialValues({});
      SharedPreferences.setMockInitialValues(stored);
      return ProviderScope(
        key: UniqueKey(),
        child: const MaterialApp(
          home: EyeBreakGate(
            interval: Duration(seconds: 5),
            breakFor: Duration(seconds: 2),
            child: Scaffold(body: Text('chapter')),
          ),
        ),
      );
    }

    testWidgets('asks for a break after the interval, and can be skipped', (tester) async {
      await tester.pumpWidget(gate());
      await tester.pump(const Duration(seconds: 4));
      expect(find.byKey(const Key('eye-break-done')), findsNothing);
      await tester.pump(const Duration(seconds: 2));
      expect(find.byKey(const Key('eye-break-done')), findsOneWidget);
      expect(find.text('Skip'), findsOneWidget);
      await tester.pump(const Duration(seconds: 3));
      expect(find.text('Done'), findsOneWidget); // the 2 seconds are over
      await tester.tap(find.byKey(const Key('eye-break-done')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('eye-break-done')), findsNothing);
      // The next break comes after another interval.
      await tester.pump(const Duration(seconds: 6));
      expect(find.byKey(const Key('eye-break-done')), findsOneWidget);
      await tester.tap(find.byKey(const Key('eye-break-done')));
      await tester.pumpAndSettle();
    });

    testWidgets('switched off in Settings: no break', (tester) async {
      await tester.pumpWidget(gate(stored: {'care_eye_breaks': false}));
      await tester.pump(const Duration(milliseconds: 10));
      await tester.pump(const Duration(seconds: 6));
      expect(find.byKey(const Key('eye-break-done')), findsNothing);
    });

    testWidgets('leaving the screen cancels the timer', (tester) async {
      await tester.pumpWidget(gate());
      await tester.pumpWidget(const MaterialApp(home: Text('elsewhere')));
      await tester.pump(const Duration(seconds: 10));
      expect(find.byKey(const Key('eye-break-done')), findsNothing);
    });
  });

  testWidgets('Care settings change the saved choice', (tester) async {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(
      const ProviderScope(
        child: MaterialApp(home: Scaffold(body: SingleChildScrollView(child: CareSettings()))),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('care-mode-on')));
    await tester.tap(find.byKey(const Key('care-size-3')));
    await tester.tap(find.byKey(const Key('care-breaks')));
    await tester.pumpAndSettle();
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString('care_eye_mode'), 'on');
    expect(prefs.getDouble('care_text_scale'), 1.3);
    expect(prefs.getBool('care_eye_breaks'), false);
    expect(find.textContaining('10 PM and 7 AM'), findsOneWidget);
  });
}
