import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/learn/data/learn_repository.dart';
import 'package:sargow/features/learn/presentation/chapter_screen.dart';
import 'package:sargow/features/study_material/data/material_access.dart';
import 'package:sargow/features/study_material/data/material_access_repository.dart';
import 'package:sargow/features/study_material/data/material_kind.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _note = <String, dynamic>{'id': 'n1', 'kind': 'NOTE', 'title': 'Note'};
const _sheet = <String, dynamic>{
  'id': 'r1',
  'kind': 'TOPIC_REVIEW',
  'title': 'Sheet',
  'isPremium': true,
};

class _Repo implements LearnRepository {
  _Repo(this.materials);
  final List<Map<String, dynamic>> materials;

  @override
  Future<Map<String, dynamic>?> track(String slug) async => null;
  @override
  Future<List<Map<String, dynamic>>> chapterMaterials(String id) async =>
      materials;
  @override
  Future<List<Map<String, dynamic>>> chapterQuizzes(String id) async => const [];
  @override
  Future<List<Map<String, dynamic>>> chapterPyqs(String id) async => const [];
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Premium implements MaterialAccessRepository {
  final asked = <String>[];

  @override
  Future<MaterialAccess> fetch(String id) async {
    asked.add(id);
    throw const PremiumRequiredException();
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<_Premium> _open(
  WidgetTester tester,
  List<Map<String, dynamic>> materials, {
  bool ml = false,
}) async {
  final access = _Premium();
  final router = GoRouter(routes: [
    GoRoute(
      path: '/',
      builder: (_, _) =>
          const ChapterScreen(trackSlug: 'class-10', topicId: 'c1'),
    ),
    GoRoute(path: '/premium', builder: (_, _) => const Text('PREMIUM PAGE')),
  ]);
  await tester.pumpWidget(ProviderScope(
    overrides: [
      learnRepositoryProvider.overrideWithValue(_Repo(materials)),
      materialAccessRepositoryProvider.overrideWithValue(access),
      appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
    ],
    child: MaterialApp.router(routerConfig: router),
  ));
  await tester.pumpAndSettle();
  return access;
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
  });

  test('picks the topic review, or nothing', () {
    expect(revisionSheetOf([_note, _sheet])?['id'], 'r1');
    expect(revisionSheetOf([_note]), isNull);
  });

  testWidgets('no revision sheet, no button', (tester) async {
    await _open(tester, [_note]);
    expect(find.text('Quick revision'), findsNothing);
  });

  testWidgets('the button is in Malayalam too', (tester) async {
    await _open(tester, [_sheet], ml: true);
    expect(find.text('വേഗ പുനരവലോകനം'), findsOneWidget);
  });

  testWidgets('a premium sheet opens the premium screen', (tester) async {
    final access = await _open(tester, [_note, _sheet]);
    await tester.tap(find.text('Quick revision'));
    await tester.pumpAndSettle();
    expect(access.asked, ['r1']);
    expect(find.text('PREMIUM PAGE'), findsOneWidget);
  });
}
