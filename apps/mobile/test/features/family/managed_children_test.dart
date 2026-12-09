import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/core/network/api_client.dart';
import 'package:sargow/core/session/app_restart.dart';
import 'package:sargow/features/auth/application/sign_out.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/family/data/managed_api.dart';
import 'package:sargow/features/family/presentation/managed_children_screen.dart';
import 'package:sargow/features/offline/offline_sync.dart';

class _Sync implements OfflineSync {
  @override
  Future<SyncReport> syncAll() async => const SyncReport();
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeApi extends ManagedApi {
  _FakeApi({this.pinSet = false}) : super(ApiClient(Dio()));

  bool pinSet;
  final String rightPin = '4827';
  final children = <ManagedChild>[
    const ManagedChild(id: 'k1', name: 'Ammu', birthYear: 2020),
  ];
  int listCalls = 0;
  Map<String, Object?>? created;
  String? savedPin;
  String? savedWithPassword;
  String? entered;
  String? removed;

  @override
  Future<List<ManagedChild>> list() async {
    listCalls++;
    return [...children];
  }

  @override
  Future<PinStatus> pinStatus() async => PinStatus(isSet: pinSet);

  @override
  Future<ManagedChild> create({
    required String name,
    required int birthYear,
    required String consentVersion,
  }) async {
    created = {
      'name': name,
      'birthYear': birthYear,
      'consentVersion': consentVersion,
    };
    final c = ManagedChild(id: 'k2', name: name, birthYear: birthYear);
    children.add(c);
    return c;
  }

  @override
  Future<void> setPin(
    String pin, {
    String? currentPin,
    String? password,
  }) async {
    savedPin = pin;
    savedWithPassword = password;
    pinSet = true;
  }

  @override
  Future<ProfileTokens> enter(String childId) async {
    entered = childId;
    return const ProfileTokens(
      accessToken: 'child-access',
      refreshToken: 'child-refresh',
    );
  }

  @override
  Future<ProfileTokens> leave(String pin) async {
    if (pin != rightPin) {
      throw DioException(
        requestOptions: RequestOptions(path: '/x'),
        response: Response(
          requestOptions: RequestOptions(path: '/x'),
          statusCode: 401,
        ),
      );
    }
    return const ProfileTokens(
      accessToken: 'parent-access',
      refreshToken: 'parent-refresh',
    );
  }

  @override
  Future<void> remove(String id) async {
    removed = id;
    children.removeWhere((c) => c.id == id);
  }
}

Widget _app(_FakeApi api, Widget home) => AppRestart(
  child: ProviderScope(
    overrides: [
      managedApiProvider.overrideWithValue(api),
      appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
      forgetLearnerDataProvider.overrideWithValue(() {}),
      offlineSyncProvider.overrideWithValue(_Sync()),
    ],
    child: MaterialApp(home: home),
  ),
);

Future<String?> _stored(String key) =>
    const FlutterSecureStorage().read(key: key);

Future<void> _type(WidgetTester tester, String key, String text) async {
  await tester.enterText(find.byKey(ValueKey(key)), text);
  await tester.pump();
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  test('offers birth years for ages 2 to 10, youngest first', () {
    final years = childBirthYears(now: DateTime(2026, 12, 9));
    expect(years.first, 2024);
    expect(years.last, 2016);
    expect(years, hasLength(9));
  });

  testWidgets('lists profiles and the PIN state', (tester) async {
    await tester.pumpWidget(_app(_FakeApi(), const ManagedChildrenScreen()));
    await tester.pumpAndSettle();
    expect(find.text('Ammu'), findsOneWidget);
    expect(find.text('Not set yet'), findsOneWidget);
    expect(find.text('Set PIN'), findsOneWidget);
  });

  testWidgets('adding a child needs a name, a year and consent', (
    tester,
  ) async {
    final api = _FakeApi();
    await tester.pumpWidget(_app(api, const ManagedChildrenScreen()));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('add-child')));
    await tester.pumpAndSettle();

    bool enabled() =>
        tester
            .widget<FilledButton>(find.byKey(const ValueKey('child-create')))
            .onPressed !=
        null;
    expect(enabled(), isFalse);
    await _type(tester, 'child-name', 'Kuttan');
    await tester.tap(find.byKey(const ValueKey('child-year')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('${DateTime.now().year - 5}').last);
    await tester.pumpAndSettle();
    expect(enabled(), isFalse);
    await tester.ensureVisible(find.byKey(const ValueKey('child-consent')));
    await tester.tap(find.byKey(const ValueKey('child-consent')));
    await tester.pumpAndSettle();
    expect(enabled(), isTrue);
    await tester.ensureVisible(find.byKey(const ValueKey('child-create')));
    await tester.tap(find.byKey(const ValueKey('child-create')));
    await tester.pumpAndSettle();

    expect(api.created, {
      'name': 'Kuttan',
      'birthYear': DateTime.now().year - 5,
      'consentVersion': familyConsentVersion,
    });
    expect(find.text('Kuttan'), findsOneWidget);
  });

  testWidgets(
    'opening a profile first sets a PIN, then switches and restarts',
    (tester) async {
      final api = _FakeApi();
      await tester.pumpWidget(_app(api, const ManagedChildrenScreen()));
      await tester.pumpAndSettle();
      expect(api.listCalls, 1);

      await tester.tap(find.byKey(const ValueKey('open-k1')));
      await tester.pumpAndSettle();
      expect(find.text('Set a parent PIN'), findsOneWidget);

      await _type(tester, 'pin-new', '4827');
      await _type(tester, 'pin-repeat', '4828');
      await tester.tap(find.byKey(const ValueKey('pin-save')));
      await tester.pumpAndSettle();
      expect(find.text('The two PINs do not match.'), findsOneWidget);
      expect(api.savedPin, isNull);

      await _type(tester, 'pin-repeat', '4827');
      await tester.tap(find.byKey(const ValueKey('pin-save')));
      await tester.pumpAndSettle();
      expect(api.savedPin, '4827');

      expect(find.text("Open Ammu's profile?"), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('open-confirm')));
      await tester.pumpAndSettle();

      expect(api.entered, 'k1');
      expect(await _stored(kAccessTokenKeyForTest), 'child-access');
      expect(await _stored(kRefreshTokenKeyForTest), 'child-refresh');
      expect(api.listCalls, 2); // the app started again
    },
  );

  testWidgets('with a PIN already set it only asks to confirm', (tester) async {
    final api = _FakeApi(pinSet: true);
    await tester.pumpWidget(_app(api, const ManagedChildrenScreen()));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('open-k1')));
    await tester.pumpAndSettle();
    expect(find.text('Set a parent PIN'), findsNothing);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(api.entered, isNull);
  });

  testWidgets('a forgotten PIN is replaced using the account password', (
    tester,
  ) async {
    final api = _FakeApi(pinSet: true);
    await tester.pumpWidget(_app(api, const ManagedChildrenScreen()));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('set-pin')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('pin-current')), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('pin-forgot')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('pin-current')), findsNothing);
    await _type(tester, 'pin-password', 'My-Password-1');
    await _type(tester, 'pin-new', '9051');
    await _type(tester, 'pin-repeat', '9051');
    await tester.tap(find.byKey(const ValueKey('pin-save')));
    await tester.pumpAndSettle();
    expect(api.savedPin, '9051');
    expect(api.savedWithPassword, 'My-Password-1');
  });

  testWidgets('removing a profile asks first', (tester) async {
    final api = _FakeApi();
    await tester.pumpWidget(_app(api, const ManagedChildrenScreen()));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('remove-k1')));
    await tester.pumpAndSettle();
    expect(api.removed, isNull);
    await tester.tap(find.byKey(const ValueKey('remove-confirm')));
    await tester.pumpAndSettle();
    expect(api.removed, 'k1');
    expect(find.text('Ammu'), findsNothing);
  });

  group('leaving a child profile', () {
    Widget host(_FakeApi api) => _app(
      api,
      Scaffold(
        body: Consumer(
          builder: (context, ref, _) => TextButton(
            key: const ValueKey('leave'),
            onPressed: () => leaveChildProfile(context, ref),
            child: const Text('Back to parent'),
          ),
        ),
      ),
    );

    testWidgets('a wrong PIN shows an error and stays', (tester) async {
      await tester.pumpWidget(host(_FakeApi()));
      await tester.tap(find.byKey(const ValueKey('leave')));
      await tester.pumpAndSettle();
      await _type(tester, 'pin-field', '1357');
      await tester.tap(find.byKey(const ValueKey('pin-submit')));
      await tester.pumpAndSettle();
      expect(find.text('Wrong PIN.'), findsOneWidget);
      expect(await _stored(kAccessTokenKeyForTest), isNull);
    });

    testWidgets('the right PIN returns the parent session', (tester) async {
      await tester.pumpWidget(host(_FakeApi()));
      await tester.tap(find.byKey(const ValueKey('leave')));
      await tester.pumpAndSettle();
      await _type(tester, 'pin-field', '4827');
      await tester.tap(find.byKey(const ValueKey('pin-submit')));
      await tester.pumpAndSettle();
      expect(await _stored(kAccessTokenKeyForTest), 'parent-access');
      expect(find.text('Parent PIN'), findsNothing);
    });
  });

  test('roles carry the managed flag', () {
    expect(MyRoles.fromJson({'student': true, 'managed': true}).managed, true);
    expect(MyRoles.fromJson({'student': true}).managed, false);
  });
}

const kAccessTokenKeyForTest = 'access_token';
const kRefreshTokenKeyForTest = 'refresh_token';
