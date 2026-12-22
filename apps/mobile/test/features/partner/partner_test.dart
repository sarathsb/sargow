import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:sargow/features/partner/data/partner_api.dart';
import 'package:sargow/features/partner/presentation/partner_card.dart';
import 'package:sargow/features/partner/presentation/partner_screen.dart';

class FakePartnerApi implements PartnerApi {
  FakePartnerApi({this.data = const PartnerData(), this.failWith});

  PartnerData data;
  Object? failWith;
  Completer<void>? gate;
  final saved = <(PartnerKind, String)>[];
  final promises = <(String, int)>[];

  @override
  Future<PartnerData> savePromise(String trigger, int minutes) async {
    promises.add((trigger, minutes));
    data = PartnerData(
      partner: data.partner,
      streak: data.streak,
      promise: StudyPromise(trigger: trigger, minutes: minutes),
    );
    return data;
  }

  @override
  Future<PartnerData> clearPromise() async {
    promises.add(('', 0));
    data = PartnerData(partner: data.partner, streak: data.streak);
    return data;
  }

  @override
  Future<PartnerData> get() async => data;

  @override
  Future<PartnerData> save(PartnerKind kind, String nickname) async {
    saved.add((kind, nickname));
    await gate?.future;
    final err = failWith;
    if (err != null) throw err;
    data = PartnerData(
      partner: StudyPartner(kind: kind, nickname: nickname, stage: 1, nextStageAt: 3),
      streak: data.streak,
      longestStreak: data.longestStreak,
      shields: data.shields,
      promise: data.promise,
    );
    return data;
  }
}

DioException refused(String code) => DioException(
  requestOptions: RequestOptions(path: '/me/partner'),
  response: Response(
    requestOptions: RequestOptions(path: '/me/partner'),
    statusCode: 400,
    data: {
      'error': {'code': code},
    },
  ),
);

Widget app(FakePartnerApi api) {
  FlutterSecureStorage.setMockInitialValues({});
  final router = GoRouter(
    routes: [
      GoRoute(
        path: '/',
        builder: (context, state) => const Scaffold(body: PartnerCard()),
      ),
      GoRoute(path: '/partner', builder: (context, state) => const PartnerScreen()),
    ],
  );
  return ProviderScope(
    key: UniqueKey(),
    overrides: [partnerApiProvider.overrideWithValue(api)],
    child: MaterialApp.router(routerConfig: router),
  );
}

void main() {
  test('parses the partner, streak and shields; an unknown kind is no partner', () {
    final d = PartnerData.fromJson({
      'partner': {'kind': 'VEZHU', 'nickname': 'Vee', 'stage': 3, 'nextStageAt': 14},
      'streak': 9,
      'longestStreak': 12,
      'shields': 2,
      'maxShields': 3,
      'shieldEveryDays': 7,
    });
    expect(d.partner?.kind, PartnerKind.vezhu);
    expect(d.partner?.stage, 3);
    expect(d.partner?.nextStageAt, 14);
    expect((d.streak, d.longestStreak, d.shields), (9, 12, 2));
    expect(PartnerData.fromJson({'partner': {'kind': 'DRAGON', 'nickname': 'x'}}).partner, isNull);
    expect(PartnerData.fromJson(const {}).shields, 0);
  });

  test('maps the server nickname codes', () {
    expect(nicknameProblemFrom(refused('NICKNAME_NOT_ALLOWED')), NicknameProblem.notAllowed);
    expect(nicknameProblemFrom(refused('NICKNAME_TOO_LONG')), NicknameProblem.tooLong);
    expect(nicknameProblemFrom(refused('OTHER')), isNull);
    expect(nicknameProblemFrom(StateError('x')), isNull);
  });

  testWidgets('no partner yet: the card invites the learner to pick one', (tester) async {
    await tester.pumpWidget(app(FakePartnerApi()));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('partner-pick')), findsOneWidget);
    expect(find.byKey(const Key('partner-streak')), findsNothing);
  });

  testWidgets('picks, names and saves; the card then shows name, streak and shields', (tester) async {
    final api = FakePartnerApi(data: const PartnerData(streak: 9, longestStreak: 9, shields: 2));
    await tester.pumpWidget(app(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('partner-pick')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('partner-kind-KIRAN')));
    await tester.enterText(find.byKey(const Key('partner-name')), '  Kuttu ');
    await tester.tap(find.byKey(const Key('partner-save')));
    await tester.pumpAndSettle();
    expect(api.saved, [(PartnerKind.kiran, 'Kuttu')]);
    expect(find.text('Kuttu'), findsOneWidget);
    expect(find.text('🔥 9'), findsOneWidget);
    expect(find.text('🛡 2/3'), findsOneWidget);
  });

  testWidgets('a refused name shows a reason and stays on the screen', (tester) async {
    final api = FakePartnerApi(failWith: refused('NICKNAME_NOT_ALLOWED'));
    await tester.pumpWidget(app(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('partner-pick')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('partner-kind-DEEPU')));
    await tester.enterText(find.byKey(const Key('partner-name')), 'Poda');
    await tester.tap(find.byKey(const Key('partner-save')));
    await tester.pumpAndSettle();
    expect(find.textContaining('cannot be used'), findsOneWidget);
    expect(find.byType(PartnerScreen), findsOneWidget);
  });

  testWidgets('needs a partner and a name before it asks the server', (tester) async {
    final api = FakePartnerApi();
    await tester.pumpWidget(app(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('partner-pick')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('partner-save')));
    await tester.pump();
    expect(find.text('Pick a partner first.'), findsOneWidget);
    await tester.tap(find.byKey(const Key('partner-kind-PENCHO')));
    await tester.pump();
    // Picking a partner suggests a name, so the box is never blank by accident.
    expect(find.text('Sparky'), findsWidgets);
    await tester.enterText(find.byKey(const Key('partner-name')), '');
    await tester.tap(find.byKey(const Key('partner-save')));
    await tester.pump();
    expect(find.text('Give your partner a name.'), findsOneWidget);
    expect(api.saved, isEmpty);
  });

  testWidgets('a tap on a suggested name fills the box and saves it', (tester) async {
    final api = FakePartnerApi();
    await tester.pumpWidget(app(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('partner-pick')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('partner-kind-PENCHO')));
    await tester.tap(find.byKey(const Key('partner-name-Buddy')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('partner-save')));
    await tester.pumpAndSettle();
    expect(api.saved.single.$2, 'Buddy');
  });

  testWidgets('a study promise: pick when and how long, save, see it on the card, take it back', (tester) async {
    final api = FakePartnerApi(
      data: const PartnerData(
        partner: StudyPartner(kind: PartnerKind.kiran, nickname: 'Kuttu', stage: 1, nextStageAt: 3),
      ),
    );
    await tester.pumpWidget(app(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('partner-card')));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.byKey(const Key('promise-save')), 300, scrollable: find.byType(Scrollable).first);
    // Both choices are needed.
    await tester.tap(find.byKey(const Key('promise-save')));
    await tester.pump();
    expect(find.text('Pick when and for how long.'), findsOneWidget);
    expect(api.promises, isEmpty);
    await tester.tap(find.byKey(const Key('promise-when-AFTER_TUITION')));
    await tester.tap(find.byKey(const Key('promise-min-15')));
    await tester.tap(find.byKey(const Key('promise-save')));
    await tester.pumpAndSettle();
    expect(api.promises, [('AFTER_TUITION', 15)]);
    // Back on the card (the screen stays; go back).
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(
      find.text('When I get home from tuition, I study with Kuttu for 15 minutes.'),
      findsOneWidget,
    );
    await tester.tap(find.byKey(const Key('partner-card')));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.byKey(const Key('promise-clear')), 300, scrollable: find.byType(Scrollable).first);
    await tester.tap(find.byKey(const Key('promise-clear')));
    await tester.pumpAndSettle();
    expect(api.promises.last, ('', 0));
  });

  testWidgets('a double tap on Save sends one request', (tester) async {
    final api = FakePartnerApi()..gate = Completer<void>();
    await tester.pumpWidget(app(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('partner-pick')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('partner-kind-PENCHO')));
    await tester.enterText(find.byKey(const Key('partner-name')), 'Pen');
    await tester.tap(find.byKey(const Key('partner-save')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('partner-save')), warnIfMissed: false);
    await tester.pump();
    expect(api.saved.length, 1);
    api.gate!.complete();
    await tester.pumpAndSettle();
  });
}
