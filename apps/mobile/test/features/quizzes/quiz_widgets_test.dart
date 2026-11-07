import 'package:flutter_test/flutter_test.dart';
import 'package:vidhyamithru_mobile/features/quizzes/presentation/widgets/quiz_widgets.dart';

void main() {
  test('formatDuration pads minutes and seconds', () {
    expect(formatDuration(null), '—');
    expect(formatDuration(0), '00:00');
    expect(formatDuration(65), '01:05');
    expect(formatDuration(600), '10:00');
  });
}
