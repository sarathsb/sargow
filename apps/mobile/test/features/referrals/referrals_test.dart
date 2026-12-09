import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/core/network/api_client.dart';
import 'package:sargow/features/referrals/data/referrals_api.dart';
import 'package:sargow/features/referrals/presentation/referrals_screen.dart';

class _Api extends ReferralsApi {
  _Api(this.info) : super(ApiClient(Dio()));
  ReferralInfo info;
  String? redeemed;
  Object? error;

  @override
  Future<ReferralInfo> mine() async => info;

  @override
  Future<ReferralInfo> redeem(String code) async {
    if (error != null) throw error!;
    redeemed = code;
    return info = ReferralInfo.fromJson({
      'eligible': true,
      'code': 'MYCODE7',
      'rewardDays': 7,
      'referredBy': true,
      'referredRewarded': false,
    });
  }
}

ReferralInfo _info(Map<String, dynamic> extra) => ReferralInfo.fromJson({
  'eligible': true,
  'code': 'MYCODE7',
  'rewardDays': 7,
  'invited': 3,
  'rewarded': 2,
  'earnedDays': 14,
  ...extra,
});

Widget _app(_Api api) => ProviderScope(
  overrides: [
    referralsApiProvider.overrideWithValue(api),
    appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
  ],
  child: const MaterialApp(home: ReferralsScreen()),
);

void main() {
  testWidgets('shows the code and what it earned', (tester) async {
    await tester.pumpWidget(_app(_Api(_info({}))));
    await tester.pumpAndSettle();
    expect(find.text('MYCODE7'), findsOneWidget);
    expect(
      find.text('Invited 3 · rewarded 2 · 14 days earned'),
      findsOneWidget,
    );
  });

  testWidgets('a child sees why there is no code', (tester) async {
    await tester.pumpWidget(
      _app(_Api(_info({'eligible': false, 'code': null}))),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('not-eligible')), findsOneWidget);
    expect(find.byKey(const ValueKey('my-code')), findsNothing);
  });

  testWidgets('applies a friend code once', (tester) async {
    final api = _Api(_info({}));
    await tester.pumpWidget(_app(api));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const ValueKey('friend-code')), 'abc234');
    await tester.tap(find.byKey(const ValueKey('redeem')));
    await tester.pumpAndSettle();
    expect(api.redeemed, 'abc234');
    expect(find.byKey(const ValueKey('referred')), findsOneWidget);
    expect(find.byKey(const ValueKey('friend-code')), findsNothing);
  });

  testWidgets('says why a code failed', (tester) async {
    final api = _Api(_info({}))
      ..error = DioException(
        requestOptions: RequestOptions(path: '/x'),
        response: Response(
          requestOptions: RequestOptions(path: '/x'),
          statusCode: 400,
          data: {'code': 'REFERRAL_TOO_LATE'},
        ),
      );
    await tester.pumpWidget(_app(api));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const ValueKey('friend-code')), 'abc234');
    await tester.tap(find.byKey(const ValueKey('redeem')));
    await tester.pumpAndSettle();
    expect(
      find.text('Codes work only in your first two weeks.'),
      findsOneWidget,
    );
  });
}
