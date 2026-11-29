import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/read_aloud/read_aloud.dart';

class _Fake implements Speaker {
  _Fake({this.available = true});
  final bool available;
  final spoken = <(String, String)>[];
  var stops = 0;
  Completer<void>? _current;

  @override
  Future<bool> supports(String locale) async => available;

  @override
  Future<void> speak(String text, String locale) {
    spoken.add((text, locale));
    return (_current = Completer<void>()).future;
  }

  @override
  Future<void> stop() async {
    stops++;
    if (!(_current?.isCompleted ?? true)) _current!.complete();
  }
}

Future<void> _pump(WidgetTester tester, Speaker speaker, String text) =>
    tester.pumpWidget(
      ProviderScope(
        overrides: [speakerProvider.overrideWithValue(speaker)],
        child: MaterialApp(
          home: Scaffold(body: ReadAloudButton(text: text)),
        ),
      ),
    );

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  test('long notes are split at sentence ends, nothing lost', () {
    final text = List.filled(20, 'One short sentence.').join(' ');
    final chunks = speechChunks(text, max: 50);
    expect(chunks.every((c) => c.length <= 50 && c.endsWith('.')), isTrue);
    expect(chunks.join(' '), text);
  });

  test('picks the voice from the script of the text', () {
    expect(localeFor('വൈദ്യുതി'), 'ml-IN');
    expect(localeFor('Electricity'), 'en-IN');
  });

  testWidgets('reads, stops, and leaving the page stops the voice', (
    tester,
  ) async {
    final speaker = _Fake();
    await _pump(tester, speaker, 'Hello.');

    await tester.tap(find.text('Read aloud'));
    await tester.pump();
    expect(speaker.spoken, [('Hello.', 'en-IN')]);

    await tester.tap(find.text('Stop'));
    await tester.pumpAndSettle();
    expect(speaker.stops, 1);
    expect(find.text('Read aloud'), findsOneWidget);

    await tester.tap(find.text('Read aloud'));
    await tester.pump();
    await tester.pumpWidget(const SizedBox());
    expect(speaker.stops, 2);
  });

  testWidgets('a missing voice is explained', (tester) async {
    await _pump(tester, _Fake(available: false), 'വൈദ്യുതി');
    await tester.tap(find.text('Read aloud'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.textContaining('no Malayalam voice'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 7));
  });
}
