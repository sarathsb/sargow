import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/ai/data/doubt_api.dart';
import 'package:sargow/features/ai/data/voice_input.dart';
import 'package:sargow/features/ai/presentation/mithru_helper.dart';

class _Api implements DoubtApi {
  final asked = <String>[];

  @override
  Future<DoubtResults> search(String q, {String? topicId}) async {
    asked.add(q);
    return const DoubtResults(materials: [], questions: []);
  }
}

class _Voice implements VoiceInput {
  _Voice(this.heard, {this.supported = true});
  final String? heard;
  final bool supported;
  final locales = <String>[];

  @override
  bool get available => supported;

  @override
  Future<String?> listen(String localeId) async {
    locales.add(localeId);
    return heard;
  }

  @override
  Future<void> stop() async {}
}

Future<_Api> _open(WidgetTester tester, _Voice voice, {bool ml = false}) async {
  final api = _Api();
  await tester.pumpWidget(ProviderScope(
    overrides: [
      doubtApiProvider.overrideWithValue(api),
      voiceInputProvider.overrideWithValue(voice),
      appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
    ],
    child: const MaterialApp(home: Scaffold(body: MithruHelper())),
  ));
  await tester.pumpAndSettle();
  return api;
}

Future<void> _speak(WidgetTester tester) async {
  await tester.tap(find.byTooltip('Speak your doubt'));
  await tester.pumpAndSettle();
}

String _typed(WidgetTester tester) =>
    tester.widget<TextField>(find.byType(TextField)).controller!.text;

void main() {
  testWidgets('no microphone, no button', (tester) async {
    await _open(tester, _Voice('x', supported: false));
    expect(find.byTooltip('Speak your doubt'), findsNothing);
  });

  testWidgets('what was heard fills the box and searches', (tester) async {
    final voice = _Voice('what is lens law');
    final api = await _open(tester, voice);
    await _speak(tester);
    expect(voice.locales, ['en_IN']);
    expect(_typed(tester), 'what is lens law');
    expect(api.asked, ['what is lens law']);
  });

  testWidgets('silence or refusal leaves the box alone', (tester) async {
    for (final heard in [null, '  ']) {
      final api = await _open(tester, _Voice(heard));
      await tester.enterText(find.byType(TextField), 'typed');
      await _speak(tester);
      expect(_typed(tester), 'typed');
      expect(api.asked, isEmpty);
      expect(find.textContaining('Could not hear'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
    }
  });

  testWidgets('Malayalam listens in Malayalam', (tester) async {
    final voice = _Voice('ലെൻസ്');
    await _open(tester, voice, ml: true);
    await tester.tap(find.byTooltip('സംശയം പറയുക'));
    await tester.pumpAndSettle();
    expect(voice.locales, ['ml_IN']);
  });
}
