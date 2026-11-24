import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/auth/presentation/register_screen.dart';

void main() {
  const en = AppStrings(ml: false);
  const ml = AppStrings(ml: true);

  String? check({
    String name = 'Anu',
    String email = 'anu@example.com',
    String password = 'secret123',
    String? confirm,
    AppStrings s = en,
  }) => registerProblem(
    s,
    name: name,
    email: email,
    password: password,
    confirm: confirm ?? password,
  );

  test('a complete form has no problem', () {
    expect(check(), isNull);
  });

  test('each missing or bad field is reported', () {
    expect(check(name: ''), 'Enter your name.');
    expect(check(email: 'anu'), 'Enter a valid email.');
    expect(check(email: 'anu@x'), 'Enter a valid email.');
    expect(check(password: 'short1'), contains('at least 8'));
    expect(check(confirm: 'different1'), contains('do not match'));
  });

  test('problems are also given in Malayalam', () {
    expect(check(name: '', s: ml), isNot(check(name: '')));
    expect(check(name: '', s: ml), isNotEmpty);
  });
}
