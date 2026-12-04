import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/ui/loading.dart';
import 'package:sargow/core/ui/splash.dart';

Widget _app(Widget child, {bool reduced = false}) => MaterialApp(
  home: Builder(
    builder: (context) => MediaQuery(
      data: MediaQuery.of(context).copyWith(disableAnimations: reduced),
      child: child,
    ),
  ),
);

void main() {
  testWidgets('plays for about two seconds, then reports done once', (
    tester,
  ) async {
    var done = 0;
    await tester.pumpWidget(
      _app(VmSplash(tagline: 'Where Minds Grow Bright', onDone: () => done++)),
    );
    await tester.pump(const Duration(milliseconds: 1000));
    expect(done, 0);
    await tester.pump(const Duration(milliseconds: 1100));
    await tester.pump();
    expect(done, 1);
    expect(find.text('Sargow'), findsOneWidget);
    expect(find.text('Where Minds Grow Bright'), findsOneWidget);
  });

  testWidgets('reduced motion finishes at once', (tester) async {
    var done = 0;
    await tester.pumpWidget(
      _app(
        VmSplash(tagline: 'x', onDone: () => done++),
        reduced: true,
      ),
    );
    await tester.pump();
    expect(done, 1);
  });

  testWidgets('a waiting splash is already drawn and shows it is busy', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(const VmSplash(tagline: 'x', animate: false, busy: true)),
    );
    expect(find.text('Sargow'), findsOneWidget);
    expect(find.byType(VmDots), findsOneWidget);
  });
}
