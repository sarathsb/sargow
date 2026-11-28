import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/ui/motion.dart';

void main() {
  for (final value in ['12', '62%', '—']) {
    testWidgets('VmStatValue ends on "$value"', (tester) async {
      await tester.pumpWidget(MaterialApp(home: VmStatValue(value)));
      await tester.pumpAndSettle();
      expect(find.text(value), findsOneWidget);
    });
  }
}
