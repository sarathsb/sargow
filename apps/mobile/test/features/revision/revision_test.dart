import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/revision/data/revision_api.dart';

void main() {
  test('cards still to learn come first', () {
    final cards = [
      {'id': 'a'},
      {'id': 'b'},
      {'id': 'c'},
    ];
    expect(unknownFirst(cards, {'a'}).map((c) => c['id']), ['b', 'c', 'a']);
  });

  test('theory marks needed for a target', () {
    int need(int internal, int target) => theoryMarksNeeded(
      theoryMax: 80,
      internalMax: 20,
      internal: internal,
      targetPercent: target,
    );
    expect(need(20, 90), 70);
    expect(need(5, 90), 85); // more than the paper: out of reach
    expect(need(20, 10), 0);
  });
}
