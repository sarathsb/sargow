import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/auth/application/sign_out.dart';
import 'package:sargow/features/learn/data/learn_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _quiz = LastItem(
  kind: LastKind.quiz,
  id: 'qz1',
  title: 'Motion quiz',
  subject: '',
);

/// Lets the providers finish their first read from storage.
Future<void> _settle() => Future<void>.delayed(const Duration(milliseconds: 20));

Future<ProviderContainer> _container() async {
  final c = ProviderContainer();
  addTearDown(c.dispose);
  c.read(lastItemProvider);
  c.read(lastChapterProvider);
  await _settle();
  return c;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('each kind has its route', () {
    expect(_quiz.route, '/quiz/qz1');
    expect(
      const LastItem(kind: LastKind.material, id: 'm1', title: 't', subject: '')
          .route,
      '/materials/m1',
    );
    expect(
      const LastItem(
        kind: LastKind.chapter,
        id: 'c1',
        title: 't',
        subject: 'Physics',
        trackSlug: 'class-10',
      ).route,
      '/chapter/class-10/c1',
    );
  });

  test('the item survives a restart', () async {
    (await _container()).read(lastItemProvider.notifier).remember(_quiz);
    await _settle();
    final next = await _container();
    expect(next.read(lastItemProvider)?.route, '/quiz/qz1');
    expect(next.read(lastItemProvider)?.title, 'Motion quiz');
  });

  test('a damaged value is ignored and removed', () async {
    for (final raw in ['{not json', '[1]', '{"kind":"nope","id":"x"}']) {
      SharedPreferences.setMockInitialValues({'vm_last_item': raw});
      final c = await _container();
      expect(c.read(lastItemProvider), isNull, reason: raw);
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('vm_last_item'), isNull, reason: raw);
    }
  });

  test('an old install only has the chapter', () async {
    SharedPreferences.setMockInitialValues({
      'vm_last_chapter': jsonEncode({
        'trackSlug': 'class-10',
        'topicId': 'c1',
        'title': 'Motion',
        'subject': 'Physics',
      }),
    });
    final c = await _container();
    expect(c.read(lastItemProvider), isNull);
    expect(
      LastItem.fromChapter(c.read(lastChapterProvider)!).route,
      '/chapter/class-10/c1',
    );
  });

  test('a finished quiz is not offered again', () async {
    final c = await _container();
    final notifier = c.read(lastItemProvider.notifier);
    await notifier.remember(_quiz);
    await notifier.quizFinished('other');
    expect(c.read(lastItemProvider)?.id, 'qz1');
    await notifier.quizFinished('qz1');
    expect(c.read(lastItemProvider), isNull);
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString('vm_last_item'), isNull);
  });

  test('signing out forgets the item and the chapter', () async {
    final c = await _container();
    await c.read(lastItemProvider.notifier).remember(_quiz);
    await c.read(lastChapterProvider.notifier).remember(const LastChapter(
          trackSlug: 'class-10',
          topicId: 'c1',
          title: 'Motion',
          subject: 'Physics',
        ));
    c.read(forgetLearnerDataProvider)();
    expect(c.read(lastItemProvider), isNull);
    expect(c.read(lastChapterProvider), isNull);
    await _settle();
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString('vm_last_item'), isNull);
    expect(prefs.getString('vm_last_chapter'), isNull);
  });
}
