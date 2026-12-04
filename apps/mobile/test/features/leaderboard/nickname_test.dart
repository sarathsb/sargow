import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/leaderboard/data/nickname_api.dart';
import 'package:sargow/features/leaderboard/presentation/nickname_button.dart';

class _FakeApi implements NicknameApi {
  final saved = <String>[];
  Object? failure;

  @override
  Future<String> load() async => 'Comet';

  @override
  Future<void> save(String nickname) async {
    if (failure != null) throw failure!;
    saved.add(nickname);
  }
}

Future<_FakeApi> _open(WidgetTester tester) async {
  final api = _FakeApi();
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        nicknameApiProvider.overrideWithValue(api),
        appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
      ],
      child: const MaterialApp(home: Scaffold(body: NicknameButton())),
    ),
  );
  await tester.tap(find.text('My leaderboard nickname'));
  await tester.pumpAndSettle();
  return api;
}

void main() {
  testWidgets('shows the current nickname and saves a new one', (tester) async {
    final api = await _open(tester);
    expect(find.text('Comet'), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'Blue Star');
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(api.saved, ['Blue Star']);
    expect(find.byType(AlertDialog), findsNothing);
  });

  testWidgets('keeps the text and shows an error when refused', (tester) async {
    final api = await _open(tester);
    api.failure = Exception('no');
    await tester.enterText(find.byType(TextField), 'abc1');
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(find.text('abc1'), findsOneWidget);
    expect(find.textContaining('Letters only'), findsWidgets);
    expect(find.byType(AlertDialog), findsOneWidget);
  });
}
