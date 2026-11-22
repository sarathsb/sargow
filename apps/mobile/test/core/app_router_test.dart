import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/config/app_router.dart';
import 'package:sargow/core/session/session_provider.dart';
import 'package:sargow/features/family/application/roles_provider.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/family/presentation/join_family_screen.dart';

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
}
