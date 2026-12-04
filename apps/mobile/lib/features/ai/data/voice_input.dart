import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:speech_to_text/speech_to_text.dart';

/// The phone's own speech recognition.
abstract class VoiceInput {
  /// Whether this kind of device can listen. Never asks for permission.
  bool get available;

  /// What was said; null when refused or unsupported, empty for silence.
  Future<String?> listen(String localeId);
  Future<void> stop();
}

class _PhoneVoiceInput implements VoiceInput {
  final _speech = SpeechToText();
  Completer<String?>? _pending;
  String _words = '';

  @override
  bool get available =>
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS);

  void _finish() {
    final pending = _pending;
    _pending = null;
    pending?.complete(_words);
  }

  @override
  Future<String?> listen(String localeId) async {
    try {
      // Asks for the microphone the first time, so only on a tap.
      final ready = await _speech.initialize(
        onError: (_) => _finish(),
        onStatus: (status) {
          if (status == SpeechToText.doneStatus) _finish();
        },
      );
      if (!ready) return null;
      _finish();
      _words = '';
      final pending = _pending = Completer<String?>();
      await _speech.listen(
        onResult: (result) {
          _words = result.recognizedWords;
          if (result.finalResult) _finish();
        },
        listenOptions: SpeechListenOptions(
          localeId: localeId,
          listenFor: const Duration(seconds: 30),
          pauseFor: const Duration(seconds: 3),
        ),
      );
      return pending.future;
    } catch (_) {
      _pending = null;
      return null;
    }
  }

  @override
  Future<void> stop() async {
    await _speech.stop();
    _finish();
  }
}

final voiceInputProvider = Provider<VoiceInput>((ref) => _PhoneVoiceInput());
