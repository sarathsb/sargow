import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/partner/data/partner_api.dart';
import 'package:sargow/features/partner/presentation/floating_partner.dart';

PartnerData _data({
  int streak = 5,
  int stage = 2,
  int? next = 7,
  int shields = 1,
}) => PartnerData(
  partner: StudyPartner(
    kind: PartnerKind.pencho,
    nickname: 'Penny',
    stage: stage,
    nextStageAt: next,
  ),
  streak: streak,
  shields: shields,
);

Widget _app(PartnerData? data, {bool reduce = false}) => ProviderScope(
  overrides: [
    partnerProvider.overrideWith((ref) async => data ?? const PartnerData()),
    appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
  ],
  child: MaterialApp(
    home: MediaQuery(
      data: MediaQueryData(
        size: const Size(400, 800),
        disableAnimations: reduce,
      ),
      child: const Scaffold(
        body: Stack(children: [Positioned.fill(child: FloatingPartner())]),
      ),
    ),
  ),
);

Future<void> _show(WidgetTester tester, Widget w) async {
  tester.view.physicalSize = const Size(400, 800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(w);
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 50));
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('speech is true to the streak', () {
    const s = AppStrings(ml: false);
    expect(partnerSpeech(s, _data(streak: 0)), contains('start a streak'));
    expect(
      partnerSpeech(s, _data(streak: 5, next: 7)),
      '5-day streak. 2 more and I grow!',
    );
    expect(
      partnerSpeech(s, _data(streak: 7, next: 14, shields: 1)),
      contains('earned a shield'),
    );
    expect(
      partnerSpeech(s, _data(streak: 40, next: null)),
      '40-day streak. Keep it going!',
    );
  });

  test('snaps to the nearer edge and grows with the stage', () {
    expect(snapsRight(300, 400), isTrue);
    expect(snapsRight(120, 400), isFalse);
    expect(partnerSize(5), greaterThan(partnerSize(1)));
    expect(partnerSize(99), partnerSize(5));
  });

  testWidgets('floats with a streak badge when there is a partner', (
    tester,
  ) async {
    await _show(tester, _app(_data()));
    expect(find.byKey(const Key('floating-partner')), findsOneWidget);
    expect(find.text('✏️'), findsOneWidget);
    expect(find.text('🔥5'), findsOneWidget);
  });

  testWidgets('shows nothing without a partner', (tester) async {
    await _show(tester, _app(null));
    expect(find.byKey(const Key('floating-partner')), findsNothing);
  });

  testWidgets('hides while the keyboard is open', (tester) async {
    tester.view.viewInsets = const FakeViewPadding(bottom: 300);
    addTearDown(tester.view.resetViewInsets);
    await _show(tester, _app(_data()));
    expect(find.byKey(const Key('floating-partner')), findsNothing);
  });

  testWidgets('tap shows what it says, and Hide removes it', (tester) async {
    await _show(tester, _app(_data()));
    await tester.tap(find.byKey(const Key('floating-partner')));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('5-day streak. 2 more and I grow!'), findsOneWidget);
    await tester.tap(find.byKey(const Key('partner-hide')));
    await tester.pump();
    expect(find.byKey(const Key('floating-partner')), findsNothing);
    // Let the speech timer finish so no timer is left pending.
    await tester.pump(const Duration(seconds: 12));
  });

  testWidgets('dragging to the left edge moves and remembers it', (
    tester,
  ) async {
    await _show(tester, _app(_data()));
    final before = tester.getTopLeft(find.byKey(const Key('floating-partner')));
    expect(before.dx, greaterThan(200));
    await tester.drag(
      find.byKey(const Key('floating-partner')),
      const Offset(-330, -150),
    );
    await tester.pump(const Duration(milliseconds: 400));
    final after = tester.getTopLeft(find.byKey(const Key('floating-partner')));
    expect(after.dx, lessThan(40));
    expect(after.dy, lessThan(before.dy));
    final saved = (await SharedPreferences.getInstance()).getString(
      'partner_float_pos',
    );
    expect(saved, startsWith('L,'));
    await tester.pump(const Duration(seconds: 12));
  });

  testWidgets('restores a saved side', (tester) async {
    SharedPreferences.setMockInitialValues({'partner_float_pos': 'L,0.200'});
    await _show(tester, _app(_data()));
    await tester.pump(const Duration(milliseconds: 100));
    expect(
      tester.getTopLeft(find.byKey(const Key('floating-partner'))).dx,
      lessThan(40),
    );
  });

  testWidgets('stands still when animations are reduced', (tester) async {
    await _show(tester, _app(_data(), reduce: true));
    final a = tester.getTopLeft(find.byKey(const Key('floating-partner')));
    await tester.pump(const Duration(seconds: 2));
    expect(tester.getTopLeft(find.byKey(const Key('floating-partner'))), a);
  });

  testWidgets('bobs when motion is allowed', (tester) async {
    await _show(tester, _app(_data()));
    final face = find.text('✏️');
    final a = tester.getTopLeft(face);
    await tester.pump(const Duration(milliseconds: 1400));
    expect(tester.getTopLeft(face).dy, isNot(a.dy));
    await tester.pumpWidget(const SizedBox());
  });
}
