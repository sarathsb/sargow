import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/study_material/data/concept_map.dart';
import 'package:sargow/features/study_material/presentation/viewers/concept_map_screen.dart';
import 'package:sargow/features/study_material/presentation/viewers/interactive_screen.dart';

ConceptMap mapOf(List<String> ids, List<List<String>> edges) =>
    ConceptMap.fromJson({
      'nodes': [
        for (final id in ids)
          {
            'id': id,
            'label': {'en': id.toUpperCase()},
          },
      ],
      'edges': [
        for (final e in edges) {'from': e[0], 'to': e[1]},
      ],
    });

void main() {
  group('layoutConceptMap', () {
    test('puts the root on top and children one level down', () {
      final pos = layoutConceptMap(
        mapOf(['a', 'b', 'c'], [
          ['a', 'b'],
          ['a', 'c'],
        ]),
      );
      expect(pos['a']!.dy, lessThan(pos['b']!.dy));
      expect(pos['b']!.dy, pos['c']!.dy);
      expect(pos['b']!.dx, isNot(pos['c']!.dx));
    });

    test('picks the node with no incoming links as the root', () {
      final pos = layoutConceptMap(
        mapOf(['b', 'a'], [
          ['a', 'b'],
        ]),
      );
      expect(pos['a']!.dy, lessThan(pos['b']!.dy));
    });

    test('unreachable nodes still get a position on the deepest level', () {
      final pos = layoutConceptMap(
        mapOf(['a', 'b', 'z'], [
          ['a', 'b'],
        ]),
      );
      expect(pos['z'], isNotNull);
      expect(pos['z']!.dy, greaterThan(pos['b']!.dy));
    });

    test('cycles do not loop forever', () {
      final pos = layoutConceptMap(
        mapOf(['a', 'b'], [
          ['a', 'b'],
          ['b', 'a'],
        ]),
      );
      expect(pos.keys, containsAll(['a', 'b']));
      expect(pos['a'], isNot(pos['b']));
    });

    test('no positions are negative', () {
      final pos = layoutConceptMap(
        mapOf(['a', 'b', 'c', 'd', 'e'], [
          ['a', 'b'],
          ['a', 'c'],
          ['a', 'd'],
          ['a', 'e'],
        ]),
      );
      for (final p in pos.values) {
        expect(p.dx, greaterThanOrEqualTo(0));
        expect(p.dy, greaterThanOrEqualTo(0));
      }
    });
  });

  testWidgets('concept map screen shows every label', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          home: ConceptMapScreen(
            title: 'Force',
            map: mapOf(['force', 'mass'], [
              ['force', 'mass'],
            ]),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('FORCE'), findsOneWidget);
    expect(find.text('MASS'), findsOneWidget);
  });

  group('isAllowedNavigation', () {
    const start = 'https://www.geogebra.org/m/abc';
    const hosts = ['phet.colorado.edu'];

    test('allows the starting host and listed hosts over https', () {
      expect(
        isAllowedNavigation('https://www.geogebra.org/x', start, hosts),
        isTrue,
      );
      expect(
        isAllowedNavigation('https://phet.colorado.edu/sim', start, hosts),
        isTrue,
      );
    });

    test('blocks other hosts, plain http and lookalikes', () {
      expect(isAllowedNavigation('https://evil.com', start, hosts), isFalse);
      expect(
        isAllowedNavigation('http://www.geogebra.org/x', start, hosts),
        isFalse,
      );
      expect(
        isAllowedNavigation('https://www.geogebra.org.evil.com', start, hosts),
        isFalse,
      );
      expect(isAllowedNavigation('intent://x', start, hosts), isFalse);
    });

    test('allows about:blank and data frames used inside activities', () {
      expect(isAllowedNavigation('about:blank', start, hosts), isTrue);
    });
  });
}
