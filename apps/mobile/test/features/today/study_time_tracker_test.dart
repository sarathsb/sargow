import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/today/application/study_time_tracker.dart';

class Harness {
  final sent = <(int, String?)>[];
  bool eligible = true;
  bool fail = false;
  late final StudyTimeTracker tracker = StudyTimeTracker(
    topicId: 't1',
    isEligible: () => eligible,
    send: (seconds, topicId) async {
      sent.add((seconds, topicId));
      if (fail) throw Exception('network');
    },
  );
}

const minute = Duration(minutes: 1);

void main() {
  routeTests();
  testWidgets('tracker posts one 60s tick per minute while resumed', (
    tester,
  ) async {
    final h = Harness()..tracker.start();
    await tester.pump(const Duration(seconds: 59));
    expect(h.sent, isEmpty);
    await tester.pump(const Duration(seconds: 1));
    expect(h.sent, [(60, 't1')]);
    await tester.pump(minute);
    await tester.pump(minute);
    expect(h.sent.length, 3);
    h.tracker.dispose();
  });

  testWidgets('tracker pauses in background and resumes', (tester) async {
    final h = Harness()..tracker.start();
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    await tester.pump(minute * 3);
    expect(h.sent, isEmpty);

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    await tester.pump(minute * 3);
    expect(h.sent, isEmpty);

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump(minute);
    expect(h.sent.length, 1);
    h.tracker.dispose();
  });

  testWidgets('tracker sends nothing when not eligible', (tester) async {
    final h = Harness()
      ..eligible = false
      ..tracker.start();
    await tester.pump(minute * 3);
    expect(h.sent, isEmpty);
    h.eligible = true;
    await tester.pump(minute);
    expect(h.sent.length, 1);
    h.tracker.dispose();
  });

  testWidgets('tracker stops on dispose', (tester) async {
    final h = Harness()..tracker.start();
    await tester.pump(minute);
    expect(h.sent.length, 1);
    h.tracker.dispose();
    await tester.pump(minute * 3);
    expect(h.sent.length, 1);
  });

  testWidgets('a failed tick is ignored and not retried in a burst', (
    tester,
  ) async {
    final h = Harness()
      ..fail = true
      ..tracker.start();
    await tester.pump(minute);
    expect(h.sent.length, 1);
    await tester.pump(const Duration(seconds: 30));
    expect(h.sent.length, 1);
    await tester.pump(const Duration(seconds: 30));
    expect(h.sent.length, 2);
    h.tracker.dispose();
  });
}

void routeTests() {
  testWidgets('route is not current while another route is pushed over it', (
    tester,
  ) async {
    final key = GlobalKey<NavigatorState>();
    late BuildContext inner;
    await tester.pumpWidget(
      MaterialApp(
        navigatorKey: key,
        home: Builder(
          builder: (c) {
            inner = c;
            return const SizedBox();
          },
        ),
      ),
    );
    expect(isRouteCurrent(inner), isTrue);
    key.currentState!.push(
      MaterialPageRoute<void>(builder: (_) => const SizedBox()),
    );
    await tester.pumpAndSettle();
    expect(isRouteCurrent(inner), isFalse);
  });
}
