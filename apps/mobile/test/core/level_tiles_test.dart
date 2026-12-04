import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/catalog/education_catalog.dart';
import 'package:sargow/core/theme/app_theme.dart';

double _contrast(Color a, Color b) {
  final x = a.computeLuminance() + 0.05, y = b.computeLuminance() + 0.05;
  return x > y ? x / y : y / x;
}

void main() {
  tearDown(() => VmColors.isDark = false);

  // Dark first: colours must not depend on what the mode was at first use.
  for (final dark in [true, false]) {
    test('every class tile is readable, dark: $dark', () {
      VmColors.isDark = dark;
      for (final level in educationLevels) {
        expect(
          _contrast(level.foreground, level.color),
          greaterThanOrEqualTo(3),
          reason: level.code,
        );
      }
    });
  }
}
