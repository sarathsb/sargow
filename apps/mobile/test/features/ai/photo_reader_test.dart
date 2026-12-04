import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/ai/data/doubt_api.dart';
import 'package:sargow/features/ai/data/photo_reader.dart';
import 'package:sargow/features/ai/presentation/mithru_helper.dart';

class _Api implements DoubtApi {
  final asked = <String>[];

  @override
  Future<DoubtResults> search(String q, {String? topicId}) async {
    asked.add(q);
    return const DoubtResults(materials: [], questions: []);
  }
}

class _Reader implements PhotoReader {
  _Reader(this.text, {this.supported = true, this.fail = false});
  final String? text;
  final bool supported;
  final bool fail;
  final asked = <bool>[];

  @override
  bool get available => supported;

  @override
  Future<String?> read({required bool camera}) async {
    asked.add(camera);
    if (fail) throw Exception('denied');
    return text;
  }
}

Future<_Api> _open(WidgetTester tester, _Reader reader) async {
  final api = _Api();
  await tester.pumpWidget(ProviderScope(
    overrides: [
      doubtApiProvider.overrideWithValue(api),
      photoReaderProvider.overrideWithValue(reader),
      appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
    ],
    child: const MaterialApp(home: Scaffold(body: MithruHelper())),
  ));
  await tester.pumpAndSettle();
  return api;
}

Future<void> _photo(WidgetTester tester, String choice) async {
  await tester.tap(find.text('Photo of a question'));
  await tester.pumpAndSettle();
  await tester.tap(find.text(choice));
  await tester.pumpAndSettle();
}

String _typed(WidgetTester tester) =>
    tester.widget<TextField>(find.byType(TextField)).controller!.text;

void main() {
  testWidgets('no camera support, no button', (tester) async {
    await _open(tester, _Reader('x', supported: false));
    expect(find.text('Photo of a question'), findsNothing);
  });

  testWidgets('read text fills the box and waits for Search', (tester) async {
    final reader = _Reader('State Lenz law');
    final api = await _open(tester, reader);
    await _photo(tester, 'Camera');
    expect(reader.asked, [true]);
    expect(_typed(tester), 'State Lenz law');
    expect(api.asked, isEmpty);
  });

  testWidgets('nothing readable says so', (tester) async {
    final api = await _open(tester, _Reader(''));
    await _photo(tester, 'Gallery');
    expect(find.text('Could not read English text in this photo.'),
        findsOneWidget);
    expect(api.asked, isEmpty);
  });

  testWidgets('cancelling changes nothing', (tester) async {
    await _open(tester, _Reader(null));
    await tester.enterText(find.byType(TextField), 'typed');
    await _photo(tester, 'Camera');
    expect(_typed(tester), 'typed');
    expect(find.textContaining('Could not'), findsNothing);
  });

  testWidgets('a refused permission is explained', (tester) async {
    await _open(tester, _Reader(null, fail: true));
    await _photo(tester, 'Camera');
    expect(find.textContaining('Could not open the camera'), findsOneWidget);
  });
}
