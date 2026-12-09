import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/core/network/api_client.dart';
import 'package:sargow/features/certificates/data/certificates_api.dart';
import 'package:sargow/features/certificates/presentation/certificates_screen.dart';

class _Api extends CertificatesApi {
  _Api(this.items) : super(ApiClient(Dio()));
  final List<Certificate> items;

  @override
  Future<List<Certificate>> list() async => items;
}

Certificate _cert(String code, String en, String ml) => Certificate.fromJson({
  'code': code,
  'title': {'en': en, 'ml': ml},
  'detail': {'en': 'Detail $code', 'ml': 'വിവരം $code'},
  'issuedAt': '2026-12-20T10:00:00.000Z',
  'verifyUrl': 'https://x/$code/view',
  'qrUrl': 'https://x/$code/qr.png',
});

Widget _app(_Api api, {bool ml = false}) => ProviderScope(
  overrides: [
    certificatesApiProvider.overrideWithValue(api),
    appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
  ],
  child: const MaterialApp(home: CertificatesScreen()),
);

void main() {
  testWidgets('lists certificates with code and date', (tester) async {
    await tester.pumpWidget(
      _app(_Api([_cert('ABCDEFGHJK', 'Diamond League', 'ഡയമണ്ട് ലീഗ്')])),
    );
    await tester.pumpAndSettle();
    expect(find.text('Diamond League'), findsOneWidget);
    expect(find.textContaining('2026-12-20 · ABCDEFGHJK'), findsOneWidget);
    expect(find.byKey(const ValueKey('share-ABCDEFGHJK')), findsOneWidget);
  });

  testWidgets('shows Malayalam when chosen', (tester) async {
    await tester.pumpWidget(
      _app(
        _Api([_cert('ABCDEFGHJK', 'Diamond League', 'ഡയമണ്ട് ലീഗ്')]),
        ml: true,
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('ഡയമണ്ട് ലീഗ്'), findsOneWidget);
  });

  testWidgets('says how to earn one when empty', (tester) async {
    await tester.pumpWidget(_app(_Api(const [])));
    await tester.pumpAndSettle();
    expect(find.text('No certificates yet'), findsOneWidget);
  });
}
