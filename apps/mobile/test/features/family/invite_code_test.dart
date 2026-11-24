import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/family/data/family_api.dart';

void main() {
  test('normalizeInviteCode upper-cases valid codes', () {
    expect(normalizeInviteCode('ABCD2345'), 'ABCD2345');
    expect(normalizeInviteCode(' abcd2345 '), 'ABCD2345');
  });

  test('normalizeInviteCode rejects anything else', () {
    for (final bad in [
      '',
      'ABCD234',
      'ABCD23456',
      'ABCD234O', // O is not in the alphabet
      'ABCD2341', // 1 is not in the alphabet
      'a/b',
      '?x',
      'ABCD 345',
    ]) {
      expect(normalizeInviteCode(bad), isNull, reason: bad);
    }
  });
}
