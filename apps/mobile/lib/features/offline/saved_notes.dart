import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/ui/async_state_view.dart';
import '../../core/ui/toast.dart';
import '../../core/ui/vm_widgets.dart';
import '../read_aloud/read_aloud.dart';
import '../study_material/presentation/note_reader.dart';

class SavedNote {
  const SavedNote({
    required this.id,
    required this.title,
    required this.body,
    this.premium = false,
  });
  final String id;
  final String title;
  final String body;
  final bool premium;

  Map<String, String> toJson() => {
    'id': id,
    'title': title,
    'body': body,
    if (premium) 'premium': '1',
  };

  static SavedNote? fromJson(Object? json) {
    if (json is! Map) return null;
    final id = json['id'], title = json['title'], body = json['body'];
    if (id is! String || title is! String || body is! String) return null;
    return SavedNote(
      id: id,
      title: title,
      body: body,
      premium: json['premium'] == '1',
    );
  }
}

/// Text notes kept on this phone for reading without a network. PDFs and
/// videos are not covered. Cleared on sign-out.
class SavedNotes {
  static const _key = 'saved_notes';

  /// Keeps preferences small; the oldest note drops off.
  static const max = 30;

  static Future<List<SavedNote>> load() async {
    try {
      final p = await SharedPreferences.getInstance();
      return [
        for (final raw in p.getStringList(_key) ?? const <String>[])
          ?SavedNote.fromJson(jsonDecode(raw)),
      ];
    } catch (_) {
      return const [];
    }
  }

  static Future<void> _write(List<SavedNote> notes) async {
    final p = await SharedPreferences.getInstance();
    await p.setStringList(_key, [
      for (final n in notes) jsonEncode(n.toJson()),
    ]);
  }

  static Future<void> save(SavedNote note) async {
    final others = (await load()).where((n) => n.id != note.id);
    await _write([note, ...others].take(max).toList());
  }

  static Future<void> remove(String id) async {
    await _write((await load()).where((n) => n.id != id).toList());
  }

  static Future<void> clear() async {
    try {
      await (await SharedPreferences.getInstance()).remove(_key);
    } catch (_) {
      // Nothing stored to clear.
    }
  }
}

class SaveOfflineButton extends ConsumerWidget {
  const SaveOfflineButton({super.key, required this.note});
  final SavedNote note;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return OutlinedButton.icon(
      icon: const Icon(CupertinoIcons.arrow_down_circle),
      label: Text(s.t('Save for offline', 'ഓഫ്‌ലൈനായി സേവ് ചെയ്യുക')),
      onPressed: () async {
        var ok = true;
        try {
          await SavedNotes.save(note);
        } catch (_) {
          ok = false;
        }
        if (!context.mounted) return;
        VmToast.show(
          context,
          ok
              ? s.t('Saved on this phone', 'ഫോണിൽ സേവ് ചെയ്തു')
              : s.t('Could not save', 'സേവ് ചെയ്യാനായില്ല'),
          type: ok ? VmToastType.success : VmToastType.error,
        );
      },
    );
  }
}

class SavedNotesScreen extends ConsumerStatefulWidget {
  const SavedNotesScreen({super.key});

  @override
  ConsumerState<SavedNotesScreen> createState() => _SavedNotesScreenState();
}

class _SavedNotesScreenState extends ConsumerState<SavedNotesScreen> {
  List<SavedNote>? _notes;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final notes = await SavedNotes.load();
    if (mounted) setState(() => _notes = notes);
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final notes = _notes;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Saved notes', 'സേവ് ചെയ്ത നോട്ടുകൾ'))),
      body: AsyncStateView(
        loading: notes == null,
        isEmpty: notes != null && notes.isEmpty,
        emptyTitle: s.t('No saved notes', 'സേവ് ചെയ്ത നോട്ടുകളില്ല'),
        emptyMessage: s.t(
          'Open a text note and choose Save for offline.',
          'ഒരു നോട്ട് തുറന്ന് ഓഫ്‌ലൈനായി സേവ് ചെയ്യുക.',
        ),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            for (final n in notes ?? const <SavedNote>[])
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: VmCard(
                  padding: EdgeInsets.zero,
                  child: ExpansionTile(
                    shape: const Border(),
                    title: Text(n.title),
                    childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                    expandedCrossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      NoteReader(
                        noteId: n.id,
                        title: n.title,
                        body: n.body,
                        canShare: !n.premium,
                      ),
                      const SizedBox(height: 12),
                      ReadAloudButton(text: n.body),
                      TextButton(
                        onPressed: () async {
                          await SavedNotes.remove(n.id);
                          await _load();
                        },
                        child: Text(s.t('Remove', 'നീക്കുക')),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
