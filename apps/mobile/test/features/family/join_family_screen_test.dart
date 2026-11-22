import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/family/presentation/join_family_screen.dart';

import 'fakes.dart';

Widget _app(FakeFamilyApi api) {
  final router = GoRouter(
    initialLocation: '/join/ABCD2345',
    routes: [
      GoRoute(
        path: '/join/:code',
        builder: (_, state) =>
            JoinFamilyScreen(code: state.pathParameters['code']!),
      ),
      GoRoute(path: '/parent', builder: (_, _) => const Text('parent home')),
    ],
  );
  return ProviderScope(
    overrides: [familyApiProvider.overrideWithValue(api)],
    child: MaterialApp.router(routerConfig: router),
  );
}

class _FailingPreview extends FakeFamilyApi {
  _FailingPreview(this.error);
  final Object error;

  @override
  Future<InvitePreview> previewInvite(String code) async => throw error;
}

void main() {
  // A stored access token means the session hydrates as signed in.
  setUp(() => FlutterSecureStorage.setMockInitialValues({'access_token': 't'}));

  testWidgets(
    'shows the child from the preview and posts accept with the consent version',
    (tester) async {
      final api = FakeFamilyApi();
      await tester.pumpWidget(_app(api));
      await tester.pumpAndSettle();

      expect(find.textContaining('Anu'), findsWidgets);
      expect(find.textContaining('Class 9'), findsOneWidget);

      // Accept stays disabled until the consent box is ticked.
      final accept = find.byKey(const Key('join-accept'));
      expect(tester.widget<FilledButton>(accept).onPressed, isNull);

      await tester.tap(find.byKey(const Key('join-consent')));
      await tester.pump();
      await tester.tap(accept);
      await tester.pumpAndSettle();

      expect(familyConsentVersion, '2026-11-draft');
      expect(api.accepted, [('ABCD2345', '2026-11-draft')]);
      expect(find.text('parent home'), findsOneWidget);
    },
  );

  testWidgets('an expired code shows a friendly message and no accept button', (
    tester,
  ) async {
    await tester.pumpWidget(_app(_FailingPreview(dioError(410))));
    await tester.pumpAndSettle();
    expect(
      find.text(const AppStrings(ml: false).familyFailure(FamilyFailure.gone)),
      findsOneWidget,
    );
    expect(find.byKey(const Key('join-accept')), findsNothing);
  });

  testWidgets('accept errors map to friendly messages and stay on the screen', (
    tester,
  ) async {
    final api = FakeFamilyApi(acceptError: dioError(409));
    await tester.pumpWidget(_app(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('join-consent')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('join-accept')));
    await tester.pumpAndSettle();
    expect(
      find.text(
        const AppStrings(ml: false).familyFailure(FamilyFailure.tooManyParents),
      ),
      findsOneWidget,
    );
    expect(find.text('parent home'), findsNothing);
  });

  testWidgets('a double tap on Accept sends one request', (tester) async {
    final api = FakeFamilyApi(delay: const Duration(milliseconds: 200));
    await tester.pumpWidget(_app(api));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('join-consent')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('join-accept')));
    await tester.tap(find.byKey(const Key('join-accept')), warnIfMissed: false);
    await tester.pumpAndSettle();
    expect(api.accepted, hasLength(1));
  });

  testWidgets('does not preview the code until the session is signed in', (
    tester,
  ) async {
    FlutterSecureStorage.setMockInitialValues({});
    final api = FakeFamilyApi();
    await tester.pumpWidget(_app(api));
    await tester.pumpAndSettle();
    expect(api.previewCalls, 0);
    expect(find.text(const AppStrings(ml: false).joinChecking), findsOneWidget);
  });
}
