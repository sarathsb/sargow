import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/ui/toast.dart';

/// Android refuses utterances much longer than this.
const _maxChunk = 3000;

/// Splits at sentence ends (including the Malayalam danda-free full stop) so
/// no piece is longer than [max].
List<String> speechChunks(String text, {int max = _maxChunk}) {
  final chunks = <String>[];
  var rest = text.trim();
  while (rest.length > max) {
    final head = rest.substring(0, max);
    var cut = head.lastIndexOf(RegExp(r'[.!?।\n]'));
    if (cut < max ~/ 2) cut = head.lastIndexOf(' ');
    if (cut <= 0) cut = max - 1;
    chunks.add(rest.substring(0, cut + 1).trim());
    rest = rest.substring(cut + 1).trim();
  }
  if (rest.isNotEmpty) chunks.add(rest);
  return chunks;
}

/// The phone's own speech engine. Nothing leaves the device through Sargow.
abstract class Speaker {
  Future<bool> supports(String locale);

  /// Completes when the whole piece has been spoken or [stop] was called.
  Future<void> speak(String text, String locale);
  Future<void> stop();
}

class _PhoneSpeaker implements Speaker {
  final _tts = FlutterTts();

  @override
  Future<bool> supports(String locale) async =>
      await _tts.isLanguageAvailable(locale) == true;

  @override
  Future<void> speak(String text, String locale) async {
    await _tts.awaitSpeakCompletion(true);
    await _tts.setLanguage(locale);
    // A little slower than default: these are notes being studied.
    await _tts.setSpeechRate(0.45);
    await _tts.speak(text);
  }

  @override
  Future<void> stop() async => _tts.stop();
}

final speakerProvider = Provider<Speaker>((ref) => _PhoneSpeaker());

/// Malayalam text is read with a Malayalam voice whatever the app language.
String localeFor(String text) =>
    RegExp(r'[ഀ-ൿ]').hasMatch(text) ? 'ml-IN' : 'en-IN';

class ReadAloudButton extends ConsumerStatefulWidget {
  const ReadAloudButton({super.key, required this.text});
  final String text;

  @override
  ConsumerState<ReadAloudButton> createState() => _ReadAloudButtonState();
}

class _ReadAloudButtonState extends ConsumerState<ReadAloudButton> {
  late final Speaker _speaker = ref.read(speakerProvider);
  bool _playing = false;

  /// Bumped on every start and stop, so an old run cannot keep going.
  int _run = 0;

  @override
  void dispose() {
    _run++;
    if (_playing) _speaker.stop().catchError((Object _) {});
    super.dispose();
  }

  Future<void> _toggle() async {
    final s = ref.read(appStringsProvider);
    final run = ++_run;
    if (_playing) {
      setState(() => _playing = false);
      await _speaker.stop().catchError((Object _) {});
      return;
    }
    setState(() => _playing = true);
    final locale = localeFor(widget.text);
    String? problem;
    try {
      if (!await _speaker.supports(locale)) {
        problem = locale == 'ml-IN'
            ? s.t(
                'This phone has no Malayalam voice. Add one in text-to-speech settings.',
                'ഈ ഫോണിൽ മലയാളം ശബ്ദമില്ല. ടെക്സ്റ്റ്-ടു-സ്പീച്ച് ക്രമീകരണത്തിൽ ചേർക്കുക.',
              )
            : s.t(
                'This phone cannot read English aloud.',
                'ഈ ഫോണിന് ഇംഗ്ലീഷ് വായിക്കാനാവില്ല.',
              );
      } else {
        for (final chunk in speechChunks(widget.text)) {
          if (run != _run || !mounted) return;
          await _speaker.speak(chunk, locale);
        }
      }
    } catch (_) {
      problem = s.t('Could not read aloud.', 'വായിക്കാനായില്ല.');
    }
    if (!mounted || run != _run) return;
    setState(() => _playing = false);
    if (problem != null) {
      VmToast.show(context, problem, type: VmToastType.error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return OutlinedButton.icon(
      onPressed: _toggle,
      icon: Icon(_playing ? CupertinoIcons.stop_fill : CupertinoIcons.speaker_2),
      label: Text(
        _playing ? s.t('Stop', 'നിർത്തുക') : s.t('Read aloud', 'വായിച്ചു കേൾക്കുക'),
      ),
    );
  }
}
