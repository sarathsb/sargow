import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/core/i18n/locale_sync.dart';
import 'package:sargow/core/network/api_client.dart';

class _Api implements ApiClient {
  @override
  Future<Map<String, dynamic>> get(String path, {Map<String, dynamic>? query, Map<String, dynamic>? headers}) async =>
      {'data': {'preferMalayalam': true}};

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('applies the saved preference and keeps it after a restart', () async {
    FlutterSecureStorage.setMockInitialValues({});
    final first = ProviderContainer(overrides: [apiClientProvider.overrideWithValue(_Api())]);
    addTearDown(first.dispose);
    await first.read(syncLocaleProvider)();
    expect(first.read(localeControllerProvider), isTrue);

    final restarted = ProviderContainer();
    addTearDown(restarted.dispose);
    restarted.read(localeControllerProvider);
    await Future<void>.delayed(Duration.zero);
    expect(restarted.read(localeControllerProvider), isTrue);
  });

  test('a choice made while storage is still loading is not overwritten', () async {
    FlutterSecureStorage.setMockInitialValues({'vm_prefer_malayalam': '0'});
    final container = ProviderContainer();
    addTearDown(container.dispose);
    await container.read(localeControllerProvider.notifier).setMalayalam(true);
    await Future<void>.delayed(Duration.zero);
    expect(container.read(localeControllerProvider), isTrue);
  });
}
