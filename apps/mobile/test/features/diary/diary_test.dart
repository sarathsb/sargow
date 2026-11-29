import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/diary/application/diary_pin.dart';
import 'package:sargow/features/diary/data/diary_api.dart';
import 'package:sargow/features/diary/presentation/diary_screen.dart';
import 'package:sargow/features/partner/data/partner_api.dart';

class FakeDiaryApi implements DiaryApi {
  FakeDiaryApi([this.pages = const []]);
  List<DiaryPage> pages;
  final saved = <(String, String?, String?, String?)>[];

  @override
  Future<List<DiaryPage>> list() async => pages;

  @override
  Future<void> save(String date, {String? learned, String? hard, String? good}) async {
    saved.add((date, learned, hard, good));
  }
}

class FakePartner implements PartnerApi {
  @override
  Future<PartnerData> get() async => const PartnerData(
    partner: StudyPartner(kind: PartnerKind.kiran, nickname: 'Kuttu', stage: 1),
  );
  @override
  dynamic noSuchMethod(Invocation i) => throw UnimplementedError();
}

void main() {
  group('DiaryPinStore', () {
    late DiaryPinStore store;
    var now = DateTime.utc(2026, 11, 25, 10);

    setUp(() {
      FlutterSecureStorage.setMockInitialValues({});
      now = DateTime.utc(2026, 11, 25, 10);
      store = DiaryPinStore(const FlutterSecureStorage(), clock: () => now);
    });

    test('a PIN is exactly 4 digits', () {
      expect(DiaryPinStore.isValid('1234'), isTrue);
      for (final bad in ['123', '12345', 'abcd', '12 4', '']) {
        expect(DiaryPinStore.isValid(bad), isFalse);
      }
    });

    test('stores a salted hash, never the PIN, and verifies it', () async {
      expect(await store.hasPin(), isFalse);
      await store.setPin('4821');
      expect(await store.hasPin(), isTrue);
      const s = FlutterSecureStorage();
      final saved = '${await s.read(key: kDiaryPinSaltKey)}${await s.read(key: kDiaryPinHashKey)}';
      expect(saved.contains('4821'), isFalse);
      expect(await store.verify('4821'), isTrue);
      expect(await store.verify('1111'), isFalse);
    });

    test('two learners with the same PIN get different hashes (salted)', () async {
      await store.setPin('4821');
      const s = FlutterSecureStorage();
      final first = await s.read(key: kDiaryPinHashKey);
      await store.setPin('4821');
      expect(await s.read(key: kDiaryPinHashKey), isNot(first));
    });

    test('5 wrong PINs lock it for a minute, even against the right PIN', () async {
      await store.setPin('4821');
      for (var i = 0; i < kPinAttempts; i++) {
        expect(await store.verify('0000'), isFalse);
      }
      expect(store.waitLeft(), isNotNull);
      expect(await store.verify('4821'), isFalse);
      now = now.add(kPinWait + const Duration(seconds: 1));
      expect(store.waitLeft(), isNull);
      expect(await store.verify('4821'), isTrue);
    });

    test('clear forgets the PIN', () async {
      await store.setPin('4821');
      await store.clear();
      expect(await store.hasPin(), isFalse);
      expect(await store.verify('4821'), isFalse);
    });
  });

  group('DiaryScreen', () {
    // 10:30 IST on 25 Nov 2026.
    final now = DateTime.utc(2026, 11, 25, 5);

    Widget app(FakeDiaryApi api) => ProviderScope(
      key: UniqueKey(),
      overrides: [
        diaryApiProvider.overrideWithValue(api),
        partnerApiProvider.overrideWithValue(FakePartner()),
      ],
      child: MaterialApp(home: DiaryScreen(now: now)),
    );

    testWidgets('first time: makes a PIN (must match), then opens the diary', (tester) async {
      FlutterSecureStorage.setMockInitialValues({});
      await tester.pumpWidget(app(FakeDiaryApi()));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('diary-set-pin')), findsOneWidget);
      await tester.enterText(find.byKey(const Key('diary-pin')), '4821');
      await tester.enterText(find.byKey(const Key('diary-pin-again')), '4822');
      await tester.tap(find.byKey(const Key('diary-pin-go')));
      await tester.pumpAndSettle();
      expect(find.text('The two PINs do not match.'), findsOneWidget);
      await tester.enterText(find.byKey(const Key('diary-pin-again')), '4821');
      await tester.tap(find.byKey(const Key('diary-pin-go')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('diary-save')), findsOneWidget);
      expect(find.text('2026-11-25'), findsOneWidget);
    });

    testWidgets('with a PIN set: wrong PIN stays locked, right PIN opens', (tester) async {
      FlutterSecureStorage.setMockInitialValues({});
      await DiaryPinStore(const FlutterSecureStorage()).setPin('4821');
      await tester.pumpWidget(app(FakeDiaryApi()));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('diary-enter-pin')), findsOneWidget);
      await tester.enterText(find.byKey(const Key('diary-pin')), '0000');
      await tester.tap(find.byKey(const Key('diary-pin-go')));
      await tester.pumpAndSettle();
      expect(find.text('That PIN is not right.'), findsOneWidget);
      expect(find.byKey(const Key('diary-save')), findsNothing);
      await tester.enterText(find.byKey(const Key('diary-pin')), '4821');
      await tester.tap(find.byKey(const Key('diary-pin-go')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('diary-save')), findsOneWidget);
    });

    testWidgets('writes today\'s page; the partner answers kindly; earlier pages are listed', (tester) async {
      FlutterSecureStorage.setMockInitialValues({});
      await DiaryPinStore(const FlutterSecureStorage()).setPin('4821');
      final api = FakeDiaryApi(const [
        DiaryPage(date: '2026-11-24', learned: 'Decimals', good: 'Cricket'),
      ]);
      await tester.pumpWidget(app(api));
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const Key('diary-pin')), '4821');
      await tester.tap(find.byKey(const Key('diary-pin-go')));
      await tester.pumpAndSettle();
      // Empty page is refused before asking the server.
      await tester.tap(find.byKey(const Key('diary-save')));
      await tester.pump();
      expect(find.text('Write at least one answer.'), findsOneWidget);
      expect(api.saved, isEmpty);
      await tester.enterText(find.byKey(const Key('diary-learned')), 'Fractions');
      await tester.enterText(find.byKey(const Key('diary-good')), 'Ate a mango');
      await tester.tap(find.byKey(const Key('diary-save')));
      await tester.pumpAndSettle();
      expect(api.saved, [('2026-11-25', 'Fractions', '', 'Ate a mango')]);
      expect(find.textContaining('Kuttu: Thank you for telling me'), findsOneWidget);
      expect(find.byKey(const Key('diary-page-2026-11-24')), findsOneWidget);
      expect(find.textContaining('Decimals'), findsOneWidget);
    });

    testWidgets('a page already written today is filled in for editing', (tester) async {
      FlutterSecureStorage.setMockInitialValues({});
      await DiaryPinStore(const FlutterSecureStorage()).setPin('4821');
      await tester.pumpWidget(
        app(FakeDiaryApi(const [DiaryPage(date: '2026-11-25', learned: 'Fractions')])),
      );
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const Key('diary-pin')), '4821');
      await tester.tap(find.byKey(const Key('diary-pin-go')));
      await tester.pumpAndSettle();
      expect(find.text('Fractions'), findsOneWidget);
    });
  });

  test('today in India, whatever zone the phone is in', () {
    expect(istDateString(DateTime.utc(2026, 11, 25, 18, 29)), '2026-11-25');
    expect(istDateString(DateTime.utc(2026, 11, 25, 18, 30)), '2026-11-26');
  });
}
