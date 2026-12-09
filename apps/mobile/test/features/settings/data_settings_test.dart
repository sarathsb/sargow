import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/offline/offline_store.dart';
import 'package:sargow/features/settings/data_settings.dart';
import 'package:sargow/features/settings/data_settings_screen.dart';

class _Store extends OfflineStore {
  int bytes = 2048;
  int cleared = 0;
  @override
  Future<int> usedBytes() async => bytes;
  @override
  Future<void> clearDownloads() async {
    cleared++;
    bytes = 0;
  }
}

Future<void> _pump(WidgetTester tester, _Store store, {bool ml = false}) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        offlineStoreProvider.overrideWithValue(store),
        appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
      ],
      child: const MaterialApp(home: DataSettingsScreen()),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('formats sizes', () {
    expect(formatBytes(512), '512 B');
    expect(formatBytes(2048), '2 KB');
    expect(formatBytes(5 * 1024 * 1024 + 200 * 1024), '5.2 MB');
    expect(formatBytes(40 * 1024 * 1024), '40 MB');
  });

  test('data saver is off by default and is remembered', () async {
    final first = DataSettingsNotifier();
    expect(first.state.dataSaver, isFalse);
    await first.setDataSaver(true);
    final second = DataSettingsNotifier();
    await Future<void>.delayed(Duration.zero);
    expect(second.state.dataSaver, isTrue);
  });

  testWidgets('switch turns data saver on', (tester) async {
    final container = ProviderContainer(
      overrides: [
        offlineStoreProvider.overrideWithValue(_Store()),
        appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(home: DataSettingsScreen()),
      ),
    );
    await tester.pumpAndSettle();
    expect(container.read(dataSettingsProvider).dataSaver, isFalse);
    await tester.tap(find.byKey(const ValueKey('data-saver')));
    await tester.pumpAndSettle();
    expect(container.read(dataSettingsProvider).dataSaver, isTrue);
  });

  testWidgets('shows the size and removes downloads after confirming', (
    tester,
  ) async {
    final store = _Store();
    await _pump(tester, store);
    expect(find.text('2 KB'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('clear-downloads')));
    await tester.pumpAndSettle();
    expect(find.text('Remove downloads?'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Remove'));
    await tester.pumpAndSettle();
    expect(store.cleared, 1);
    expect(find.text('0 B'), findsOneWidget);
    final button = tester.widget<OutlinedButton>(
      find.byKey(const ValueKey('clear-downloads')),
    );
    expect(button.onPressed, isNull);
  });

  testWidgets('cancel keeps the downloads; Malayalam title', (tester) async {
    final store = _Store();
    await _pump(tester, store, ml: true);
    expect(find.text('ഡാറ്റയും ഡൗൺലോഡുകളും'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('clear-downloads')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('റദ്ദാക്കുക'));
    await tester.pumpAndSettle();
    expect(store.cleared, 0);
  });

  group('store', () {
    late Directory tmp;
    late OfflineStore store;
    setUp(() async {
      tmp = await Directory.systemTemp.createTemp('data_settings');
      store = OfflineStore(() async => tmp);
    });
    tearDown(() => tmp.delete(recursive: true));

    test(
      'counts downloads, not the queue, and clear keeps the queue',
      () async {
        final src = File('${tmp.path}/src.pdf')
          ..writeAsBytesSync(List.filled(4000, 1));
        await store.savePdf(
          OfflinePdf(materialId: 'm1', title: 'T', savedAt: DateTime.now()),
          src,
        );
        await store.finish(
          PendingSync(
            packId: 'p1',
            quizId: 'q1',
            title: 'Q',
            answers: const {
              'a': ['A'],
            },
            startedAt: DateTime.now(),
            finishedAt: DateTime.now(),
            timeTakenSec: 5,
          ),
        );
        expect(await store.usedBytes(), greaterThan(4000));
        await store.clearDownloads();
        expect(await store.pdfs(), isEmpty);
        expect(await store.queue(), hasLength(1));
        expect(await store.usedBytes(), lessThan(50));
      },
    );
  });
}
