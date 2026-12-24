import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/catalog/education_catalog.dart';
import 'package:sargow/features/learn/data/learn_repository.dart';
import 'package:sargow/features/learn/presentation/learn_screens.dart';

/// Classes come from the API, which the admin panel fills: nothing is built in.
class FakeLevels extends LearnRepository {
  FakeLevels({this.counts = const {}, this.exams = const {}, this.fail = false, this.allGroups = false})
    : super(() => throw StateError('no network'), false);

  final Map<String, int> counts;
  final Map<String, List<Map<String, dynamic>>> exams;
  final bool fail;
  /// Serve every group from /exams/groups, like the live API.
  final bool allGroups;
  final levelCalls = <String>[];

  @override
  Future<List<Map<String, dynamic>>> levels() async {
    if (fail) throw StateError('down');
    // The API sends groups in their own order.
    return [
      for (final l in educationLevels)
        if (counts[l.code] != null) {'level': l.code, 'count': counts[l.code]},
    ];
  }

  @override
  Future<List<Map<String, dynamic>>> groups() async {
    if (!allGroups) throw StateError('groups unavailable');
    return [for (final l in educationLevels) {'code': l.code}];
  }

  @override
  Future<List<Map<String, dynamic>>> examsForLevel(String level) async {
    levelCalls.add(level);
    return exams[level] ?? const [];
  }
}

Widget app(FakeLevels repo, Widget home) {
  FlutterSecureStorage.setMockInitialValues({});
  return ProviderScope(
    key: UniqueKey(),
    overrides: [learnRepositoryProvider.overrideWithValue(repo)],
    child: MaterialApp(home: home),
  );
}

void main() {
  testWidgets('Learn lists only the levels the panel has published', (tester) async {
    await tester.pumpWidget(
      app(FakeLevels(counts: const {'HS': 3, 'COMPETITIVE': 6}), const LearnScreen()),
    );
    await tester.pumpAndSettle();
    expect(find.text('High School'), findsOneWidget);
    expect(find.text('Competitive exams'), findsOneWidget);
    expect(find.text('Kindergarten'), findsNothing);
    expect(find.text('Undergraduate'), findsNothing);
  });

  testWidgets('every group is listed; the ones with nothing published say Coming soon', (tester) async {
    await tester.pumpWidget(
      app(FakeLevels(counts: const {'HS': 3}, allGroups: true), const LearnScreen()),
    );
    await tester.pumpAndSettle();
    expect(find.text('Kindergarten'), findsOneWidget);
    expect(find.text('High School'), findsOneWidget);
    expect(find.byKey(const Key('soon-KG')), findsOneWidget);
    expect(find.byKey(const Key('soon-HS')), findsNothing);
  });

  testWidgets('nothing published: a calm "coming soon", not a list of empty levels', (tester) async {
    await tester.pumpWidget(app(FakeLevels(), const LearnScreen()));
    await tester.pumpAndSettle();
    expect(find.text('Classes are coming soon'), findsOneWidget);
    expect(find.text('High School'), findsNothing);
  });

  testWidgets('a failed load says so, never a made-up list', (tester) async {
    await tester.pumpWidget(app(FakeLevels(fail: true), const LearnScreen()));
    await tester.pumpAndSettle();
    expect(find.text('Could not load classes.'), findsOneWidget);
    expect(find.text('High School'), findsNothing);
  });

  testWidgets('a level shows the classes the panel created, in the panel order', (tester) async {
    final repo = FakeLevels(
      counts: const {'HS': 2},
      exams: {
        'HS': [
          {'slug': 'hs-class-9', 'name': {'en': 'Class 9', 'ml': 'ക്ലാസ് 9'}},
          {'slug': 'hs-class-8', 'name': {'en': 'Class 8'}},
        ],
      },
    );
    await tester.pumpWidget(app(repo, const LevelScreen(code: 'HS')));
    await tester.pumpAndSettle();
    expect(repo.levelCalls, ['HS']);
    final nine = tester.getTopLeft(find.text('Class 9')).dy;
    final eight = tester.getTopLeft(find.text('Class 8')).dy;
    expect(nine, lessThan(eight));
  });

  testWidgets('every level asks the API, not just Competitive', (tester) async {
    final repo = FakeLevels(
      exams: {
        'KG': [
          {'slug': 'kg-lkg', 'name': {'en': 'LKG'}},
        ],
      },
    );
    await tester.pumpWidget(app(repo, const LevelScreen(code: 'KG')));
    await tester.pumpAndSettle();
    expect(find.text('LKG'), findsOneWidget);
  });

  testWidgets('a level with no published class says so', (tester) async {
    await tester.pumpWidget(app(FakeLevels(), const LevelScreen(code: 'UG')));
    await tester.pumpAndSettle();
    expect(find.text('Coming soon'), findsOneWidget);
  });
}
