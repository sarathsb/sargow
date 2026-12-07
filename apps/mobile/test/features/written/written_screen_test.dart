import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/written/data/written_api.dart';
import 'package:sargow/features/written/presentation/written_screen.dart';

const _key = {
  'modelAnswer': {'en': 'Plants make food using sunlight.'},
  'points': [
    {'en': 'Uses sunlight'},
    {'en': 'Needs chlorophyll'},
    {'en': 'Gives oxygen'},
  ],
  'explanation': {'en': 'Photosynthesis.'},
};

class _FakeApi extends WrittenApi {
  _FakeApi({this.answered = false}) : super(() => throw UnimplementedError());

  final bool answered;
  String? sentText;
  List<int>? sentPoints;

  @override
  Future<WrittenDetail> get(String id) async => WrittenDetail.fromJson({
    'id': id,
    'type': 'SHORT_ANSWER',
    'stem': {'en': 'Why do plants need sunlight?'},
    'maxLength': 1000,
    'pointCount': 3,
    if (answered) ...{
      'mine': {
        'text': 'For food',
        'pointsHit': [0],
        'pointsTotal': 3,
        'checked': true,
      },
      ..._key,
    },
  });

  @override
  Future<Map<String, dynamic>> answer(String id, String text) async {
    sentText = text;
    return {
      'mine': {'text': text, 'pointsHit': <int>[], 'checked': false},
      ..._key,
    };
  }

  @override
  Future<Map<String, dynamic>> check(String id, List<int> pointsHit) async {
    sentPoints = pointsHit;
    return {
      'mine': {
        'text': 'Plants use sunlight',
        'pointsHit': pointsHit,
        'pointsTotal': 3,
        'checked': true,
      },
    };
  }
}

Future<void> _pump(WidgetTester tester, _FakeApi api, {bool ml = false}) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        writtenApiProvider.overrideWithValue(api),
        appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
      ],
      child: const MaterialApp(home: WrittenScreen(questionId: 'q1')),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> _tapVisible(WidgetTester tester, Finder f) async {
  // The list builds lazily: scroll until the target exists.
  await tester.scrollUntilVisible(
    f,
    150,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  testWidgets('write, see the model answer, tick points, save marks', (
    tester,
  ) async {
    final api = _FakeApi();
    await _pump(tester, api);

    expect(find.text('Model answer'), findsNothing);
    final compare = find.text('Compare with model answer');
    expect(
      tester
          .widget<FilledButton>(
            find.ancestor(of: compare, matching: find.byType(FilledButton)),
          )
          .onPressed,
      isNull,
    );

    await tester.enterText(
      find.byKey(const ValueKey('written-answer')),
      '  Plants use sunlight  ',
    );
    await tester.pump();
    await _tapVisible(tester, compare);
    expect(api.sentText, 'Plants use sunlight');
    expect(find.text('Model answer'), findsOneWidget);
    expect(find.text('Plants make food using sunlight.'), findsOneWidget);

    await _tapVisible(tester, find.byKey(const ValueKey('point-2')));
    await _tapVisible(tester, find.byKey(const ValueKey('point-0')));
    await _tapVisible(tester, find.text('Save my marks'));
    expect(api.sentPoints, [0, 2]);
    expect(find.text('You covered 2 of 3 points.'), findsOneWidget);
  });

  testWidgets('opens on the saved answer and marks, and can write again', (
    tester,
  ) async {
    final api = _FakeApi(answered: true);
    await _pump(tester, api);
    expect(find.text('For food'), findsOneWidget);
    expect(find.text('You covered 1 of 3 points.'), findsOneWidget);
    final first = tester.widget<CheckboxListTile>(
      find.byKey(const ValueKey('point-0')),
    );
    expect(first.value, isTrue);

    await _tapVisible(tester, find.text('Write again'));
    expect(find.byKey(const ValueKey('written-answer')), findsOneWidget);
    expect(find.text('For food'), findsOneWidget);
  });

  testWidgets('Malayalam', (tester) async {
    await _pump(tester, _FakeApi(), ml: true);
    expect(find.text('ഉത്തരം എഴുതാം'), findsOneWidget);
    expect(find.text('മാതൃകാ ഉത്തരവുമായി ഒത്തുനോക്കൂ'), findsOneWidget);
  });

  test('parses list rows without any key', () {
    final item = WrittenItem.fromJson({
      'id': 'q1',
      'type': 'LONG_ANSWER',
      'stem': {'en': 'Explain'},
      'pointCount': 4,
      'locked': false,
      'mine': {'checked': true, 'pointsHit': 3, 'pointsTotal': 4},
    });
    expect(item.isLong, isTrue);
    expect(item.checked, isTrue);
    expect(item.pointsHit, 3);
  });
}
