import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/core/network/api_client.dart';
import 'package:sargow/features/premium/presentation/premium_screen.dart';

/// Shape of `GET /subscription/plans` as served by the API for the seeded
/// plans (apps/api/prisma/seed.ts): `features` is a JSON object of flags.
const _plansResponse = {
  'success': true,
  'data': [
    {
      'id': '6b0f0c5e-0000-4000-8000-000000000001',
      'code': 'monthly_basic',
      'name': {'en': 'Monthly Basic', 'ml': 'മാസിക ബേസിക്'},
      'description': {'en': 'Premium quizzes and materials for 30 days'},
      'priceInPaise': 9900,
      'currency': 'INR',
      'durationDays': 30,
      'features': {
        'premiumQuizzes': true,
        'premiumMaterials': true,
        'adFree': true,
      },
      'isActive': true,
      'sortOrder': 1,
    },
    {
      'id': '6b0f0c5e-0000-4000-8000-000000000002',
      'code': 'quarterly_plus',
      'name': {'en': 'Quarterly Plus', 'ml': 'ത്രൈമാസിക പ്ലസ്'},
      'description': {'en': 'Full premium access for 90 days'},
      'priceInPaise': 24900,
      'currency': 'INR',
      'durationDays': 90,
      'features': {
        'premiumQuizzes': true,
        'premiumMaterials': true,
        'advancedMocks': true,
        'analytics': true,
        'adFree': false,
      },
      'isActive': true,
      'sortOrder': 2,
    },
  ],
  'requestId': 'test',
};

class _FakeApi extends ApiClient {
  _FakeApi() : super(Dio());

  @override
  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, dynamic>? query,
  }) async {
    if (path == '/subscription/plans') {
      return Map<String, dynamic>.from(_plansResponse);
    }
    if (path == '/subscription') {
      return {'success': true, 'data': null, 'requestId': 'test'};
    }
    throw StateError('unexpected GET $path');
  }
}

Future<void> _pump(WidgetTester tester, {required bool ml}) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        apiClientProvider.overrideWithValue(_FakeApi()),
        appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
      ],
      child: const MaterialApp(home: PremiumScreen()),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  testWidgets('renders live plans whose features are a flag object',
      (tester) async {
    await _pump(tester, ml: false);

    expect(tester.takeException(), isNull);
    expect(find.text('Monthly Basic'), findsOneWidget);
    expect(find.text('Quarterly Plus'), findsOneWidget);
    expect(find.text('• Premium quizzes'), findsNWidgets(2));
    expect(find.text('• Ad-free'), findsOneWidget);
    expect(find.text('• Advanced mock tests'), findsOneWidget);
  });

  testWidgets('shows plan names and features in Malayalam', (tester) async {
    await _pump(tester, ml: true);

    expect(tester.takeException(), isNull);
    expect(find.text('മാസിക ബേസിക്'), findsOneWidget);
    expect(find.text('• പ്രീമിയം ക്വിസുകൾ'), findsNWidgets(2));
  });
}
