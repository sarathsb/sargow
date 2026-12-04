import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/ui/loading.dart';
import 'package:sargow/core/config/app_router.dart';
import 'package:sargow/core/network/api_client.dart';
import 'package:sargow/core/session/session_provider.dart';
import 'package:sargow/features/auth/presentation/login_screen.dart';
import 'package:sargow/features/family/application/roles_provider.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/family/presentation/join_family_screen.dart';
import 'package:sargow/features/home/presentation/home_shell.dart';

import '../features/family/fakes.dart';

class _App extends ConsumerWidget {
  const _App();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Like main.dart: the router is rebuilt whenever the session changes.
    return MaterialApp.router(routerConfig: ref.watch(routerProvider));
  }
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  testWidgets('an invite link opened signed out resumes after login', (
    tester,
  ) async {
    final api = FakeFamilyApi();
    final container = ProviderContainer(
      overrides: [
        familyApiProvider.overrideWithValue(api),
        rolesProvider.overrideWith((ref) async => api.roles),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(container: container, child: const _App()),
    );
    await tester.pumpAndSettle();

    container.read(routerProvider).go('/join/ABCD2345');
    await tester.pumpAndSettle();
    expect(find.byType(JoinFamilyScreen), findsNothing);
    expect(container.read(pendingJoinCodeProvider), 'ABCD2345');

    await container
        .read(sessionProvider.notifier)
        .setAuthenticated(accessToken: 'a', refreshToken: 'r');
    await tester.pumpAndSettle();

    expect(find.byType(JoinFamilyScreen), findsOneWidget);
    expect(container.read(pendingJoinCodeProvider), isNull);
  });

  group('cold start from an invite link while the session is unknown', () {
    Future<(ProviderContainer, FakeFamilyApi, Completer<void>)> boot(
      WidgetTester tester,
      Map<String, String> stored,
    ) async {
      FlutterSecureStorage.setMockInitialValues(stored);
      tester.binding.platformDispatcher.defaultRouteNameTestValue =
          '/join/ABCD2345';
      addTearDown(
        tester.binding.platformDispatcher.clearDefaultRouteNameTestValue,
      );
      final gate = Completer<void>();
      final api = FakeFamilyApi();
      final container = ProviderContainer(
        overrides: [
          secureStorageProvider.overrideWithValue(_GatedStorage(gate.future)),
          familyApiProvider.overrideWithValue(api),
          rolesProvider.overrideWith((ref) async => api.roles),
        ],
      );
      addTearDown(container.dispose);
      await tester.pumpWidget(
        UncontrolledProviderScope(container: container, child: const _App()),
      );
      await tester.pump();
      return (container, api, gate);
    }

    testWidgets('keeps the code, then resumes after sign-in', (tester) async {
      final (container, api, gate) = await boot(tester, {});
      expect(find.byType(JoinFamilyScreen), findsNothing);
      expect(api.previewCalls, 0);
      expect(container.read(pendingJoinCodeProvider), 'ABCD2345');

      gate.complete();
      await tester.pumpAndSettle();
      expect(find.byType(LoginScreen), findsOneWidget);
      expect(container.read(pendingJoinCodeProvider), 'ABCD2345');

      await container
          .read(sessionProvider.notifier)
          .setAuthenticated(accessToken: 'a', refreshToken: 'r');
      await tester.pumpAndSettle();
      expect(find.byType(JoinFamilyScreen), findsOneWidget);
      expect(container.read(pendingJoinCodeProvider), isNull);
    });

    testWidgets('opens the join screen when the session is signed in', (
      tester,
    ) async {
      final (container, api, gate) = await boot(tester, {'access_token': 't'});
      expect(find.byType(JoinFamilyScreen), findsNothing);
      expect(api.previewCalls, 0);

      gate.complete();
      await tester.pumpAndSettle();
      expect(find.byType(JoinFamilyScreen), findsOneWidget);
      expect(api.previewCalls, 1);
      expect(container.read(pendingJoinCodeProvider), isNull);
    });
  });

  testWidgets('a cold start on /home holds on the splash until the session is known', (
    tester,
  ) async {
    FlutterSecureStorage.setMockInitialValues({'access_token': 't'});
    final gate = Completer<void>();
    final api = FakeFamilyApi(
      roles: const MyRoles(student: false, parentOf: [
        ParentOf(studentUserId: 's1', displayName: 'Anu'),
      ]),
    );
    final container = ProviderContainer(
      overrides: [
        secureStorageProvider.overrideWithValue(_GatedStorage(gate.future)),
        familyApiProvider.overrideWithValue(api),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(container: container, child: const _App()),
    );
    await tester.pump();
    expect(find.byType(HomeShell), findsNothing);
    expect(find.byType(VmLoading), findsOneWidget);
  });

  testWidgets('a signed-in account that has not onboarded is sent to onboarding', (
    tester,
  ) async {
    FlutterSecureStorage.setMockInitialValues({'access_token': 't'});
    final api = FakeFamilyApi();
    final container = ProviderContainer(
      overrides: [
        familyApiProvider.overrideWithValue(api),
        rolesProvider.overrideWith((ref) async => api.roles),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(container: container, child: const _App()),
    );
    await tester.pumpAndSettle();
    String path() => container
        .read(routerProvider)
        .routerDelegate
        .currentConfiguration
        .uri
        .path;
    expect(path(), '/home');
    container.read(onboardingNeededProvider.notifier).state = true;
    await tester.pump();
    await tester.pumpAndSettle();
    expect(path(), '/onboarding');
    // Finishing onboarding clears the flag; /home is allowed again.
    container.read(onboardingNeededProvider.notifier).state = false;
    container.read(routerProvider).go('/home');
    await tester.pumpAndSettle();
    expect(path(), '/home');
  });

  group('malformed invite links', () {
    Future<ProviderContainer> open(
      WidgetTester tester,
      String path,
      Map<String, String> stored,
    ) async {
      FlutterSecureStorage.setMockInitialValues(stored);
      tester.binding.platformDispatcher.defaultRouteNameTestValue = path;
      addTearDown(
        tester.binding.platformDispatcher.clearDefaultRouteNameTestValue,
      );
      final api = FakeFamilyApi();
      final container = ProviderContainer(
        overrides: [
          familyApiProvider.overrideWithValue(api),
          rolesProvider.overrideWith((ref) async => api.roles),
        ],
      );
      addTearDown(container.dispose);
      await tester.pumpWidget(
        UncontrolledProviderScope(container: container, child: const _App()),
      );
      await tester.pumpAndSettle();
      return container;
    }

    for (final path in [
      '/join/',
      '/join/a%2Fb',
      '/join/%3Fx',
      '/join/ABCD234O',
      '/join/ABCD2345/extra',
    ]) {
      testWidgets('$path signed out: nothing stored, ends on login', (
        tester,
      ) async {
        final container = await open(tester, path, {});
        expect(container.read(pendingJoinCodeProvider), isNull);
        expect(find.byType(JoinFamilyScreen), findsNothing);
        expect(find.byType(LoginScreen), findsOneWidget);
      });
    }

    testWidgets('a bad link while signed in is dropped, not replayed', (
      tester,
    ) async {
      final container = await open(tester, '/join/a%2Fb', {
        'access_token': 't',
      });
      expect(container.read(pendingJoinCodeProvider), isNull);
      expect(find.byType(JoinFamilyScreen), findsNothing);
      final router = container.read(routerProvider);
      expect(router.routeInformationProvider.value.uri.path, '/home');
    });

    testWidgets('a lower-case code is stored upper-cased and joins', (
      tester,
    ) async {
      final container = await open(tester, '/join/abcd2345', {});
      expect(container.read(pendingJoinCodeProvider), 'ABCD2345');
      await container
          .read(sessionProvider.notifier)
          .setAuthenticated(accessToken: 'a', refreshToken: 'r');
      await tester.pumpAndSettle();
      expect(find.byType(JoinFamilyScreen), findsOneWidget);
      expect(container.read(pendingJoinCodeProvider), isNull);
    });
  });
}

/// Secure storage whose reads wait, so the session stays `unknown`.
class _GatedStorage extends FlutterSecureStorage {
  const _GatedStorage(this._open);
  final Future<void> _open;

  @override
  Future<String?> read({
    required String key,
    IOSOptions? iOptions,
    AndroidOptions? aOptions,
    LinuxOptions? lOptions,
    WebOptions? webOptions,
    MacOsOptions? mOptions,
    WindowsOptions? wOptions,
  }) async {
    await _open;
    return super.read(key: key);
  }
}
