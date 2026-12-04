import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/study_plan/data/study_plan_api.dart';

void main() {
  test('a week day reads its tasks and their routes', () {
    final day = WeekDay.fromJson({
      'date': '2027-01-04',
      'items': [
        {'title': 'Quiz: Physics', 'done': false, 'durationMin': 30, 'route': '/quiz/q1'},
      ],
    });
    expect(day.date, '2027-01-04');
    expect(day.tasks.single.route, '/quiz/q1');
    expect(day.tasks.single.durationMin, 30);
  });
}
