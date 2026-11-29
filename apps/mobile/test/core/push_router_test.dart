import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/push/push_router.dart';

void main() {
  test('pushRouteFor returns route for allowed prefixes and null for others', () {
    expect(pushRouteFor({'route': '/parent/child/abc'}), '/parent/child/abc');
    expect(pushRouteFor({'route': '/quiz/42'}), '/quiz/42');
    expect(pushRouteFor({'route': '/home'}), '/home');
    expect(pushRouteFor({'route': 'https://evil'}), isNull);
    expect(pushRouteFor({'route': '//evil.com'}), isNull);
    expect(pushRouteFor({'route': '/admin'}), isNull);
    expect(pushRouteFor({'route': 42}), isNull);
    expect(pushRouteFor({}), isNull);
  });
}
