import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/habits/garden_api.dart';
import 'package:sargow/features/habits/garden_screen.dart';
import 'package:sargow/features/habits/study_room.dart';

Widget host(Widget home, List<Override> overrides) {
  FlutterSecureStorage.setMockInitialValues({});
  return ProviderScope(overrides: overrides, child: MaterialApp(home: home));
}

Plant plant(String id, PlantState state, int dueIn) => Plant(
  topicId: id,
  examSlug: 'hs-class-9',
  nameEn: 'Topic $id',
  nameMl: 'Topic $id',
  state: state,
  dueIn: dueIn,
  mastery: 50,
);

void main() {
  test('room items unlock by longest streak and never lock again', () {
    expect(unlockedItems(0).map((i) => i.emoji), ['🛏️']);
    expect(unlockedItems(7).length, 3);
    expect(unlockedItems(60).length, roomItems.length);
  });

  testWidgets('garden says how many plants need water and lists them', (tester) async {
    final data = GardenData(
      plants: [plant('a', PlantState.wilting, -9), plant('b', PlantState.healthy, 4)],
      needWater: 1,
    );
    await tester.pumpWidget(host(const GardenScreen(), [gardenProvider.overrideWith((ref) async => data)]));
    await tester.pumpAndSettle();
    expect(find.text('1 plants need water.'), findsOneWidget);
    expect(find.text('Wilting: needs water now'), findsOneWidget);
    expect(find.text('Fresh for 4 more days'), findsOneWidget);
  });

  testWidgets('empty garden invites the first practice', (tester) async {
    await tester.pumpWidget(
      host(const GardenScreen(), [gardenProvider.overrideWith((ref) async => const GardenData())]),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('first seed'), findsOneWidget);
  });
}
