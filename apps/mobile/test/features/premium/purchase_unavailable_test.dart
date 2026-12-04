import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/premium/data/billing_api.dart';
import 'package:sargow/features/premium/presentation/premium_screen.dart';

class _Billing implements BillingApi {
  _Billing(this.purchasable);
  final bool purchasable;

  @override
  Future<List<Map<String, dynamic>>> plans() async => [
        {'code': 'monthly', 'name': {'en': 'Monthly'}, 'priceInPaise': 9900, 'interval': 'month', 'purchasable': purchasable},
      ];

  @override
  Future<Map<String, dynamic>?> mine() async => null;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  Future<void> open(WidgetTester tester, bool purchasable) async {
    FlutterSecureStorage.setMockInitialValues({});
    tester.view.physicalSize = const Size(1200, 3000);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(ProviderScope(
      overrides: [billingApiProvider.overrideWithValue(_Billing(purchasable))],
      child: const MaterialApp(home: PremiumScreen()),
    ));
    await tester.pumpAndSettle();
  }

  testWidgets('says buying is unavailable and disables paying', (tester) async {
    await open(tester, false);
    expect(find.text('Buying premium is not available yet.'), findsOneWidget);
    expect(tester.widget<FilledButton>(find.widgetWithText(FilledButton, 'Pay once')).onPressed, isNull);
  });

  testWidgets('keeps paying enabled when the server can charge', (tester) async {
    await open(tester, true);
    expect(find.text('Buying premium is not available yet.'), findsNothing);
    expect(tester.widget<FilledButton>(find.widgetWithText(FilledButton, 'Pay once')).onPressed, isNotNull);
  });
}
