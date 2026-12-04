import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/onboarding/presentation/onboarding_screen.dart';

void main() {
  testWidgets('choosing Malayalam in onboarding switches the app at once', (tester) async {
    FlutterSecureStorage.setMockInitialValues({});
    tester.view.physicalSize = const Size(1200, 4000);
    addTearDown(tester.view.reset);
    final container = ProviderContainer();
    addTearDown(container.dispose);
    await tester.pumpWidget(UncontrolledProviderScope(
      container: container,
      child: const MaterialApp(home: OnboardingScreen()),
    ));
    await tester.pumpAndSettle();
    expect(container.read(localeControllerProvider), isFalse);

    await tester.tap(find.text('Prefer Malayalam where available'));
    await tester.pumpAndSettle();
    expect(container.read(localeControllerProvider), isTrue);
  });
}
