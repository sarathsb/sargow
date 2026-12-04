import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/classes/presentation/classes_screen.dart';
import 'package:sargow/features/live/data/live_api.dart';
import 'package:sargow/features/live/presentation/live_coming_soon.dart';

Widget _app(Widget home, {required bool enabled, bool ml = false}) =>
    ProviderScope(
      overrides: [
        liveClassesEnabledProvider.overrideWithValue(enabled),
        appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
        // Reading the API while classes are off is a bug.
        liveApiProvider.overrideWith((ref) => throw StateError('no live API')),
      ],
      child: MaterialApp(home: home),
    );

void main() {
  testWidgets('classes tab says coming soon, with nothing to book', (t) async {
    await t.pumpWidget(_app(const ClassesScreen(), enabled: false));
    await t.pumpAndSettle();
    expect(find.text('Online classes'), findsOneWidget);
    expect(find.text('Online classes are coming soon.'), findsOneWidget);
    expect(find.text('Teachers'), findsNothing);
    expect(find.byType(ButtonStyleButton), findsNothing);
  });

  testWidgets('Malayalam', (t) async {
    await t.pumpWidget(_app(const ClassesScreen(), enabled: false, ml: true));
    await t.pumpAndSettle();
    expect(find.text('ഓൺലൈൻ ക്ലാസുകൾ ഉടൻ വരുന്നു.'), findsOneWidget);
  });

  testWidgets('the gate hides a live screen while off', (t) async {
    await t.pumpWidget(
      _app(const LiveGate(child: Text('studio')), enabled: false),
    );
    expect(find.text('studio'), findsNothing);
    expect(find.text('Online classes are coming soon.'), findsOneWidget);
  });

  testWidgets('the gate shows the screen once classes are on', (t) async {
    await t.pumpWidget(
      _app(const LiveGate(child: Text('studio')), enabled: true),
    );
    expect(find.text('studio'), findsOneWidget);
  });
}
