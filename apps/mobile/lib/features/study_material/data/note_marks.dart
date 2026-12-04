import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// A learner's own marks on one note: highlighted sentences and jottings.
class NoteMark {
  const NoteMark({this.highlights = const {}, this.jottings = ''});
  final Set<String> highlights;
  final String jottings;
}

/// Kept on this phone only. Cleared on sign-out, except the text size, which
/// belongs to the phone.
class NoteMarks {
  static const _prefix = 'note_marks_';
  static const _sizeKey = 'note_text_size';

  static Future<NoteMark> load(String id) async {
    try {
      final raw = (await SharedPreferences.getInstance()).getString(
        '$_prefix$id',
      );
      if (raw == null) return const NoteMark();
      final json = jsonDecode(raw) as Map<String, dynamic>;
      return NoteMark(
        highlights: {...(json['h'] as List).cast<String>()},
        jottings: json['j'] as String,
      );
    } catch (_) {
      return const NoteMark();
    }
  }

  static Future<void> save(String id, NoteMark mark) async {
    try {
      final p = await SharedPreferences.getInstance();
      if (mark.highlights.isEmpty && mark.jottings.isEmpty) {
        await p.remove('$_prefix$id');
        return;
      }
      await p.setString(
        '$_prefix$id',
        jsonEncode({'h': mark.highlights.toList(), 'j': mark.jottings}),
      );
    } catch (_) {
      // The marks stay on screen; there is nowhere to keep them.
    }
  }

  static Future<double?> loadTextSize() async {
    try {
      return (await SharedPreferences.getInstance()).getDouble(_sizeKey);
    } catch (_) {
      return null;
    }
  }

  static Future<void> saveTextSize(double size) async {
    try {
      await (await SharedPreferences.getInstance()).setDouble(_sizeKey, size);
    } catch (_) {
      // Keeps the size for this visit only.
    }
  }

  static Future<void> clear() async {
    try {
      final p = await SharedPreferences.getInstance();
      for (final key in p.getKeys().where((k) => k.startsWith(_prefix))) {
        await p.remove(key);
      }
    } catch (_) {
      // Nothing stored to clear.
    }
  }
}
