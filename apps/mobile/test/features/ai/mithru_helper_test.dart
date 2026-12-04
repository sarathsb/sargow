import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/ai/data/doubt_api.dart';
import 'package:sargow/features/ai/presentation/ai_screen.dart';
import 'package:sargow/features/learn/data/learn_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _Api implements DoubtApi {
  _Api(this.results, {this.fail = false});
  DoubtResults results;
  bool fail;
  final asked = <(String, String?)>[];

  @override
  Future<DoubtResults> search(String q, {String? topicId}) async {
    asked.add((q, topicId));
    if (fail) throw Exception('offline');
    return results;
  }
}

class _Repo implements LearnRepository {
  _Repo(this.materials);
  final List<Map<String, dynamic>> materials;

  @override
  Future<List<Map<String, dynamic>>> chapterMaterials(String id) async =>
      materials;
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

const _found = DoubtResults(
  materials: [
    {'id': 'n1', 'kind': 'NOTE', 'title': {'en': 'Lens notes'}},
  ],
  questions: [
    {
      'id': 'q1',
      'year': 2024,
      'locked': false,
      'stem': {'en': 'State Lenz law'},
      'explanation': {'en': 'It opposes the change.'},
    },
    {
      'id': 'q2',
      'year': 2023,
      'locked': true,
      'stem': {'en': 'Premium question'},
      'explanation': null,
    },
  ],
);

Future<_Api> _open(
  WidgetTester tester, {
  DoubtResults results = _found,
  bool fail = false,
  bool ml = false,
  String? topicId,
  List<Map<String, dynamic>> materials = const [],
}) async {
  tester.view.physicalSize = const Size(800, 2400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final api = _Api(results, fail: fail);
  Widget page(String text) => Scaffold(body: Text(text));
  final router = GoRouter(routes: [
    GoRoute(
      path: '/',
      builder: (_, _) => AiScreen(
        trackSlug: topicId == null ? null : 'class-10',
        topicId: topicId,
      ),
    ),
    GoRoute(
      path: '/materials/:id',
      builder: (_, s) => page('MATERIAL ${s.pathParameters['id']}'),
    ),
    GoRoute(
      path: '/chapter/:slug/:id',
      builder: (_, s) => page('CHAPTER ${s.pathParameters['id']}'),
    ),
    GoRoute(path: '/premium', builder: (_, _) => page('PREMIUM PAGE')),
    GoRoute(path: '/progress', builder: (_, _) => page('PROGRESS PAGE')),
    GoRoute(path: '/planner', builder: (_, _) => page('PLANNER PAGE')),
  ]);
  await tester.pumpWidget(ProviderScope(
    overrides: [
      doubtApiProvider.overrideWithValue(api),
      learnRepositoryProvider.overrideWithValue(_Repo(materials)),
      appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
    ],
    child: MaterialApp.router(routerConfig: router),
  ));
  await tester.pumpAndSettle();
  return api;
}

Future<void> _ask(WidgetTester tester, String text) async {
  await tester.enterText(find.byType(TextField), text);
  await tester.tap(find.text('Search'));
  await tester.pumpAndSettle();
}

Future<void> _tap(WidgetTester tester, String text) async {
  await tester.tap(find.text(text));
  await tester.pumpAndSettle();
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
  });

  testWidgets('a note result opens the note', (tester) async {
    final api = await _open(tester);
    await _ask(tester, '  lens law  ');
    expect(api.asked, [('lens law', null)]);
    await _tap(tester, 'Lens notes');
    expect(find.text('MATERIAL n1'), findsOneWidget);
  });

  testWidgets('a past question shows its explanation', (tester) async {
    await _open(tester);
    await _ask(tester, 'lens law');
    await _tap(tester, 'State Lenz law');
    expect(find.text('It opposes the change.'), findsOneWidget);
  });

  testWidgets('a locked question opens premium', (tester) async {
    await _open(tester);
    await _ask(tester, 'lens law');
    await _tap(tester, 'Premium question');
    expect(find.text('PREMIUM PAGE'), findsOneWidget);
  });

  testWidgets('nothing found still offers the chapter', (tester) async {
    final api = await _open(
      tester,
      results: const DoubtResults(materials: [], questions: []),
      topicId: 'c1',
    );
    await _ask(tester, 'zzz');
    expect(api.asked, [('zzz', 'c1')]);
    expect(find.textContaining('Nothing found'), findsOneWidget);
    await _tap(tester, 'Practise this chapter');
    expect(find.text('CHAPTER c1'), findsOneWidget);
  });

  testWidgets('an error offers a retry', (tester) async {
    final api = await _open(tester, fail: true);
    await _ask(tester, 'lens');
    api.fail = false;
    await _tap(tester, 'Retry');
    expect(find.text('Lens notes'), findsOneWidget);
  });

  testWidgets('an empty doubt is not sent, a long one is cut', (tester) async {
    final api = await _open(tester);
    await _ask(tester, '   ');
    expect(api.asked, isEmpty);
    await _ask(tester, 'a' * 900);
    expect(api.asked.single.$1.length, 500);
  });

  testWidgets('Summarise only with a topic review', (tester) async {
    await _open(tester, topicId: 'c1', materials: [
      {'id': 'n1', 'kind': 'NOTE', 'title': 'Note'},
    ]);
    expect(find.text('Summarise'), findsNothing);
  });

  testWidgets('Summarise is there with one', (tester) async {
    await _open(tester, topicId: 'c1', materials: [
      {'id': 'r1', 'kind': 'TOPIC_REVIEW', 'title': 'Sheet'},
    ]);
    expect(find.text('Summarise'), findsOneWidget);
  });

  testWidgets('shortcuts without a chapter', (tester) async {
    await _open(tester);
    expect(find.text('Practise this chapter'), findsNothing);
    expect(find.text('Study plan'), findsOneWidget);
    await _tap(tester, 'Weak chapters');
    expect(find.text('PROGRESS PAGE'), findsOneWidget);
  });

  testWidgets('Malayalam labels', (tester) async {
    await _open(tester, ml: true);
    expect(find.text('തിരയുക'), findsOneWidget);
    expect(find.text('പഠന പദ്ധതി'), findsOneWidget);
  });
}
