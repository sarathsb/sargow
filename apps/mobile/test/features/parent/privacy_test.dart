import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/family/application/roles_provider.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/parent/data/privacy_api.dart';
import 'package:sargow/features/parent/presentation/privacy_screen.dart';

class FakePrivacyApi implements PrivacyApi {
  FakePrivacyApi({this.failSummary = false, this.failErase = false});
  final bool failSummary;
  final bool failErase;
  final summaryCalls = <String>[];
  final exports = <String>[];
  final erased = <String>[];

  @override
  Future<PrivacySummary> summary(String childId) async {
    summaryCalls.add(childId);
    if (failSummary) throw StateError('down');
    return PrivacySummary.fromJson({
      'child': {'displayName': 'Anu'},
      'consent': {'givenAt': '2026-11-01T10:00:00.000Z', 'version': 'v1'},
      'holds': {
        'attempts': 4,
        'dailyLogs': 3,
        'topicProgress': 2,
        'plannerItems': 1,
        'bookmarks': 0,
        'studyPartner': true,
        'studyPromise': false,
        'diaryPages': 5,
      },
    });
  }

  @override
  Future<String> exportJson(String childId) async {
    exports.add(childId);
    return '{}';
  }

  @override
  Future<void> erase(String childId) async {
    erased.add(childId);
    if (failErase) throw StateError('down');
  }
}

Widget app(FakePrivacyApi api, {String childId = 'c1'}) {
  FlutterSecureStorage.setMockInitialValues({});
  return ProviderScope(
    key: UniqueKey(),
    overrides: [
      privacyApiProvider.overrideWithValue(api),
      rolesProvider.overrideWith(
        (ref) async => const MyRoles(
          student: false,
          parentOf: [ParentOf(studentUserId: 'c1', displayName: 'Anu')],
        ),
      ),
    ],
    child: MaterialApp(home: PrivacyScreen(childId: childId)),
  );
}

void main() {
  testWidgets('shows consent and what is held; the diary is only a count', (tester) async {
    await tester.pumpWidget(app(FakePrivacyApi()));
    await tester.pumpAndSettle();
    expect(find.text('Anu'), findsOneWidget);
    expect(find.textContaining('You gave consent on 2026-11-01'), findsOneWidget);
    expect(find.textContaining('Diary pages (private'), findsOneWidget);
    expect(find.text('5'), findsOneWidget);
    expect(find.text('4'), findsOneWidget);
  });

  testWidgets('a child who is not linked: not found, nothing is requested', (tester) async {
    final api = FakePrivacyApi();
    await tester.pumpWidget(app(api, childId: 'someone-else'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('privacy-not-found')), findsOneWidget);
    expect(api.summaryCalls, isEmpty);
  });

  testWidgets('a failed load shows retry, never made-up numbers', (tester) async {
    final api = FakePrivacyApi(failSummary: true);
    await tester.pumpWidget(app(api));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('privacy-retry')), findsOneWidget);
    expect(find.text('4'), findsNothing);
    await tester.tap(find.byKey(const Key('privacy-retry')));
    await tester.pumpAndSettle();
    expect(api.summaryCalls.length, greaterThan(1));
  });

  testWidgets('download asks the server for the export of this child', (tester) async {
    final api = FakePrivacyApi();
    await tester.pumpWidget(app(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('privacy-download')));
    await tester.pumpAndSettle();
    expect(api.exports, ['c1']);
  });

  testWidgets('erase needs the word DELETE typed, then erases once', (tester) async {
    final api = FakePrivacyApi();
    await tester.pumpWidget(app(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('privacy-erase')));
    await tester.pumpAndSettle();
    TextButton confirm() => tester.widget<TextButton>(find.byKey(const Key('erase-confirm')));
    expect(confirm().onPressed, isNull);
    await tester.enterText(find.byKey(const Key('erase-word')), 'delete me');
    await tester.pump();
    expect(confirm().onPressed, isNull);
    await tester.enterText(find.byKey(const Key('erase-word')), 'DELETE');
    await tester.pump();
    expect(confirm().onPressed, isNotNull);
    await tester.tap(find.byKey(const Key('erase-confirm')));
    await tester.pumpAndSettle();
    expect(api.erased, ['c1']);
    expect(find.text('Learning history erased.'), findsOneWidget);
  });

  testWidgets('cancelling the erase dialog deletes nothing', (tester) async {
    final api = FakePrivacyApi();
    await tester.pumpWidget(app(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('privacy-erase')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(api.erased, isEmpty);
  });

  testWidgets('a failed erase says nothing was deleted', (tester) async {
    final api = FakePrivacyApi(failErase: true);
    await tester.pumpWidget(app(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('privacy-erase')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('erase-word')), 'DELETE');
    await tester.pump();
    await tester.tap(find.byKey(const Key('erase-confirm')));
    await tester.pumpAndSettle();
    expect(find.text('Could not erase. Nothing was deleted.'), findsOneWidget);
  });
}
