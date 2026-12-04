import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/ui/notebook.dart';
import 'package:sargow/features/study_material/data/note_marks.dart';
import 'package:sargow/features/study_material/presentation/note_reader.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _body =
    'Plants make food in leaves. This is photosynthesis.\nRoots take in water.';

Future<void> _pump(WidgetTester tester, {bool canShare = true}) async {
  await tester.pumpWidget(
    ProviderScope(
      child: MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: NoteReader(
              noteId: 'n1',
              title: 'Plants',
              body: _body,
              canShare: canShare,
            ),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

/// The text of every span painted with a background colour.
List<String> _marked(WidgetTester tester) {
  final out = <String>[];
  for (final rich in tester.widgetList<RichText>(find.byType(RichText))) {
    rich.text.visitChildren((span) {
      if (span is TextSpan && span.style?.backgroundColor != null) {
        out.add(span.text!.trim());
      }
      return true;
    });
  }
  return out;
}

double _fontSize(WidgetTester tester) {
  double? size;
  final rich = tester.widget<RichText>(
    find.textContaining('Roots take', findRichText: true),
  );
  rich.text.visitChildren((span) {
    size ??= span.style?.fontSize;
    return true;
  });
  return size!;
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('the note is written on a notebook page', (tester) async {
    await _pump(tester);
    expect(find.byType(VmNotebookCard), findsOneWidget);
  });

  testWidgets('a tapped sentence is highlighted and remembered', (tester) async {
    await _pump(tester);
    await tester.tapOnText(find.textRange.ofSubstring('photosynthesis'));
    await tester.pumpAndSettle();
    expect(_marked(tester), ['This is photosynthesis.']);
    expect((await NoteMarks.load('n1')).highlights, {
      'This is photosynthesis.',
    });

    await tester.tapOnText(find.textRange.ofSubstring('photosynthesis'));
    await tester.pumpAndSettle();
    expect(_marked(tester), isEmpty);
  });

  testWidgets('search marks the matches and counts them', (tester) async {
    await _pump(tester);
    await tester.tap(find.byTooltip('Search in note'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.widgetWithText(TextField, 'Find a word'),
      'IN',
    );
    await tester.pumpAndSettle();
    expect(_marked(tester), ['in', 'in']);
    expect(find.text('2 found'), findsOneWidget);
  });

  testWidgets('text size grows and is kept', (tester) async {
    await _pump(tester);
    final before = _fontSize(tester);
    await tester.tap(find.byTooltip('Bigger text'));
    await tester.pumpAndSettle();
    expect(_fontSize(tester), greaterThan(before));
    expect(await NoteMarks.loadTextSize(), _fontSize(tester));
  });

  testWidgets('own jottings are kept and cleared with learner data', (
    tester,
  ) async {
    await _pump(tester);
    await tester.enterText(
      find.widgetWithText(TextField, 'Write your own points'),
      'revise on Friday',
    );
    await tester.pumpAndSettle();
    expect((await NoteMarks.load('n1')).jottings, 'revise on Friday');

    await NoteMarks.clear();
    expect((await NoteMarks.load('n1')).jottings, isEmpty);
  });

  testWidgets('share is offered only when allowed', (tester) async {
    await _pump(tester);
    expect(find.byTooltip('Share note'), findsOneWidget);
    await _pump(tester, canShare: false);
    expect(find.byTooltip('Share note'), findsNothing);
  });
}
