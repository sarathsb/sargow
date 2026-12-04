import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/ui/async_state_view.dart';
import 'package:sargow/core/ui/loading.dart';

Widget _app(Widget child, {bool still = false}) => MaterialApp(
  home: Builder(
    builder: (context) => MediaQuery(
      data: MediaQuery.of(context).copyWith(disableAnimations: still),
      child: Scaffold(body: child),
    ),
  ),
);

void main() {
  testWidgets('a page shows shapes while loading, then its content', (
    tester,
  ) async {
    final handle = tester.ensureSemantics();
    await tester.pumpWidget(
      _app(const AsyncStateView(loading: true, child: Text('content'))),
    );
    expect(find.byType(VmLoading), findsOneWidget);
    expect(find.bySemanticsLabel('Loading'), findsOneWidget);
    expect(find.text('content'), findsNothing);

    await tester.pumpWidget(
      _app(const AsyncStateView(loading: false, child: Text('content'))),
    );
    await tester.pumpAndSettle();
    expect(find.byType(VmLoading), findsNothing);
    expect(find.text('content'), findsOneWidget);
    handle.dispose();
  });

  testWidgets('reduced motion: nothing moves', (tester) async {
    await tester.pumpWidget(
      _app(const Column(children: [VmLoading(), VmDots()]), still: true),
    );
    // Times out if anything keeps animating.
    await tester.pumpAndSettle();
  });

  testWidgets('every shape fits a short box and a scrolling list', (
    tester,
  ) async {
    for (final shape in VmLoadingShape.values) {
      await tester.pumpWidget(
        _app(SizedBox(height: 90, child: VmLoading(shape: shape))),
      );
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(
        _app(ListView(children: [VmLoading(shape: shape)])),
      );
      expect(tester.takeException(), isNull);
    }
  });

  testWidgets('a busy button keeps its width', (tester) async {
    Widget button(bool busy) => _app(
      Center(
        child: FilledButton(
          onPressed: () {},
          child: VmBusy(busy: busy, child: const Text('Save changes')),
        ),
      ),
    );
    await tester.pumpWidget(button(false));
    final width = tester.getSize(find.byType(FilledButton)).width;
    await tester.pumpWidget(button(true));
    expect(tester.getSize(find.byType(FilledButton)).width, width);
    expect(find.byType(VmDots), findsOneWidget);
  });

  test('no bare spinners outside the file viewers', () {
    final offenders = Directory('lib')
        .listSync(recursive: true)
        .whereType<File>()
        .where((f) => f.path.endsWith('.dart'))
        .where(
          (f) => !f.path
              .replaceAll('\\', '/')
              .contains('study_material/presentation/viewers/'),
        )
        .where(
          (f) => f.readAsStringSync().contains('CircularProgressIndicator'),
        )
        .map((f) => f.path)
        .toList();
    expect(offenders, isEmpty);
  });
}
