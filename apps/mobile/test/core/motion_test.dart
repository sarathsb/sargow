import 'package:flutter/cupertino.dart' show CupertinoPageTransition;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/ui/motion.dart';

Widget _app({required bool reduced}) => MaterialApp(
  theme: ThemeData(
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: vmPageTransitions,
    ),
  ),
  builder: (context, child) => MediaQuery(
    data: MediaQuery.of(context).copyWith(disableAnimations: reduced),
    child: child!,
  ),
  home: Builder(
    builder: (context) => TextButton(
      onPressed: () => Navigator.of(context).push(
        MaterialPageRoute<void>(builder: (_) => const Text('second')),
      ),
      child: const Text('go'),
    ),
  ),
);

void main() {
  testWidgets('pages slide in like on iOS', (tester) async {
    await tester.pumpWidget(_app(reduced: false));
    await tester.tap(find.text('go'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.byType(CupertinoPageTransition), findsWidgets);
    expect(tester.getTopLeft(find.text('second')).dx, greaterThan(0));
    await tester.pumpAndSettle();
  });

  testWidgets('reduced motion shows the page in place', (tester) async {
    await tester.pumpWidget(_app(reduced: true));
    await tester.tap(find.text('go'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    expect(tester.getTopLeft(find.text('second')).dx, 0);
    await tester.pumpAndSettle();
  });

  testWidgets('the first rows of a list arrive one by one', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: ListView(
          children: vmStagger([for (var i = 0; i < 9; i++) Text('row $i')]),
        ),
      ),
    );
    expect(find.byType(VmReveal), findsNWidgets(6));
    expect(find.text('row 8'), findsOneWidget);
    await tester.pumpAndSettle();
  });
}
