import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/notifications/data/realtime.dart';

void main() {
  test('socket address follows the API address', () {
    expect(realtimeUri('https://api.example.com/api/v1').toString(), 'wss://api.example.com/api/v1/realtime');
    expect(realtimeUri('http://10.0.2.2:3000/api/v1/').toString(), 'ws://10.0.2.2:3000/api/v1/realtime');
  });
}
