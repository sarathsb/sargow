import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/leaderboard/data/nickname_api.dart';
import 'package:sargow/features/leaderboard/presentation/avatar_picker.dart';
import 'package:sargow/features/leaderboard/presentation/leaderboard_screen.dart';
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

  final savedAvatars = <String?>[];

  @override
  Future<String?> loadAvatar() async => 'owl';

  @override
  Future<void> saveAvatar(String? avatar) async {
    if (failure != null) throw failure!;
    savedAvatars.add(avatar);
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

  testWidgets('avatar picker marks the current one and saves a new pick', (
    tester,
  ) async {
    final api = _FakeApi();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          nicknameApiProvider.overrideWithValue(api),
          appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
        ],
        child: const MaterialApp(home: Scaffold(body: AvatarButton())),
      ),
    );
    await tester.tap(find.text('My avatar'));
    await tester.pumpAndSettle();
    expect(find.text('Choose your avatar'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('avatar-tiger')));
    await tester.pumpAndSettle();
    expect(api.savedAvatars, ['tiger']);
    expect(find.text('Choose your avatar'), findsNothing);
  });

  test('leaderboard rows show the avatar, else initials', () {
    final withAvatar = LeaderboardRow.fromApi({
      'rank': 1,
      'score': 10,
      'user': {'displayName': 'Asha Nair', 'avatar': 'owl'},
    }, 'Learner');
    expect(withAvatar.tileLabel, '🦉');
    final plain = LeaderboardRow.fromApi({
      'rank': 2,
      'score': 9,
      'user': {'displayName': 'Asha Nair', 'avatar': null},
    }, 'Learner');
    expect(plain.tileLabel, 'AN');
  });
}
