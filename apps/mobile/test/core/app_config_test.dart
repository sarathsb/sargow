import 'package:flutter_test/flutter_test.dart';
import 'package:vidhyamithru_mobile/core/config/app_config.dart';

void main() {
  test('release builds hide demo mode unless explicitly allowed', () {
    expect(demoModeAllowed(releaseBuild: true, allowDefine: false), isFalse);
    expect(demoModeAllowed(releaseBuild: true, allowDefine: true), isTrue);
    expect(demoModeAllowed(releaseBuild: false, allowDefine: false), isTrue);
  });
}
