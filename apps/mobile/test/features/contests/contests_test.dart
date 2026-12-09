import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/core/network/api_client.dart';
import 'package:sargow/features/contests/data/contests_api.dart';
import 'package:sargow/features/contests/presentation/battles_screen.dart';
import 'package:sargow/features/contests/presentation/league_screen.dart';

class _Api extends ContestsApi {
  _Api({this.week, List<Battle>? battles})
    : battles_ = battles ?? [],
      super(ApiClient(Dio()));

  final LeagueWeek? week;
  final List<Battle> battles_;
  String? joined;
  String? createdFor;
  Object? joinError;

  @override
  Future<LeagueWeek> league() async => week!;

  @override
  Future<List<Battle>> battles() async => [...battles_];

  @override
  Future<List<ExamOption>> exams() async => [
    const ExamOption('e1', {'en': 'Class 4'}),
  ];

  @override
  Future<Battle> create(String examId) async {
    createdFor = examId;
    final b = Battle.fromJson({
      'id': 'b9',
      'quizId': 'q9',
      'state': 'WAITING',
      'code': 'ABC234',
      'myDone': false,
      'theirDone': false,
      'xpEarned': 0,
    });
    battles_.add(b);
    return b;
  }

  @override
  Future<Battle> join(String code) async {
    if (joinError != null) throw joinError!;
    joined = code;
    return battles_.first;
  }
}

Widget _app(_Api api, Widget home) => ProviderScope(
  overrides: [
    contestsApiProvider.overrideWithValue(api),
    appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
  ],
  child: MaterialApp(home: home),
);

Map<String, dynamic> _json(Map<String, dynamic> extra) => {
  'id': 'b1',
  'quizId': 'q1',
  'state': 'ACTIVE',
  'myDone': false,
  'theirDone': false,
  'xpEarned': 0,
  ...extra,
};

void main() {
  testWidgets('shows tier, rank and the zones', (tester) async {
    final week = LeagueWeek.fromJson({
      'tier': 'GOLD',
      'joined': true,
      'myXp': 120,
      'myRank': 2,
      'endsAt': DateTime.now()
          .add(const Duration(days: 2, hours: 3))
          .toIso8601String(),
      'up': 5,
      'down': 5,
      'minXpToPromote': 30,
      'lastWeek': {'outcome': 'PROMOTED'},
      'standings': [
        {'rank': 1, 'name': 'Anu', 'xp': 200, 'me': false, 'zone': 'PROMOTE'},
        {'rank': 2, 'name': 'You', 'xp': 120, 'me': true, 'zone': 'PROMOTE'},
      ],
    });
    await tester.pumpWidget(_app(_Api(week: week), const LeagueScreen()));
    await tester.pumpAndSettle();
    expect(find.text('Gold'), findsOneWidget);
    expect(find.textContaining('120 XP'), findsWidgets);
    expect(find.text('Anu'), findsOneWidget);
    expect(find.textContaining('moved up'), findsOneWidget);
    expect(find.textContaining('Top 5 move up'), findsOneWidget);
  });

  testWidgets('tells a learner with no XP yet how to join', (tester) async {
    final week = LeagueWeek.fromJson({
      'tier': 'BRONZE',
      'joined': false,
      'myXp': 0,
      'endsAt': DateTime.now().add(const Duration(days: 3)).toIso8601String(),
    });
    await tester.pumpWidget(_app(_Api(week: week), const LeagueScreen()));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('league-empty')), findsOneWidget);
  });

  testWidgets('starts a battle and shows its code', (tester) async {
    final api = _Api();
    await tester.pumpWidget(_app(api, const BattlesScreen()));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('no-battles')), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('start-battle')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('exam-e1')));
    await tester.pumpAndSettle();
    expect(api.createdFor, 'e1');
    expect(find.text('ABC234'), findsOneWidget);
    expect(find.text('Waiting for a friend to join'), findsOneWidget);
  });

  testWidgets('joins by code, uppercase-ready, and shows a clear error', (
    tester,
  ) async {
    final api = _Api(battles: [Battle.fromJson(_json({}))]);
    await tester.pumpWidget(_app(api, const BattlesScreen()));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const ValueKey('battle-code')), 'xyz789');
    await tester.tap(find.byKey(const ValueKey('join-battle')));
    await tester.pumpAndSettle();
    expect(api.joined, 'xyz789');

    api.joinError = DioException(
      requestOptions: RequestOptions(path: '/x'),
      response: Response(
        requestOptions: RequestOptions(path: '/x'),
        statusCode: 409,
        data: {'code': 'BATTLE_FULL'},
      ),
    );
    await tester.enterText(find.byKey(const ValueKey('battle-code')), 'full11');
    await tester.tap(find.byKey(const ValueKey('join-battle')));
    await tester.pumpAndSettle();
    expect(find.text('Someone already joined that battle.'), findsOneWidget);
  });

  testWidgets('shows the result and XP once both finished, no Play button', (
    tester,
  ) async {
    final done = Battle.fromJson(
      _json({
        'state': 'DONE',
        'myDone': true,
        'theirDone': true,
        'myScore': 8,
        'theirScore': 6,
        'result': 'WIN',
        'xpEarned': 20,
        'opponent': {'name': 'Ravi'},
      }),
    );
    await tester.pumpWidget(_app(_Api(battles: [done]), const BattlesScreen()));
    await tester.pumpAndSettle();
    expect(find.text('You won · 8 – 6 · +20 XP'), findsOneWidget);
    expect(find.byKey(const ValueKey('play-b1')), findsNothing);
  });

  testWidgets('offers Play while a battle is open for me', (tester) async {
    final b = Battle.fromJson(
      _json({
        'theirDone': true,
        'opponent': {'name': 'Ravi'},
      }),
    );
    await tester.pumpWidget(_app(_Api(battles: [b]), const BattlesScreen()));
    await tester.pumpAndSettle();
    expect(find.text('They finished. Your turn!'), findsOneWidget);
    expect(find.byKey(const ValueKey('play-b1')), findsOneWidget);
  });
}
