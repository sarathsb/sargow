import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/notebook.dart';
import '../data/note_marks.dart';

const _sizes = [14.0, 16.0, 18.0, 21.0, 24.0];

/// Sentences, so one tap highlights one idea (English and Malayalam).
final _sentenceEnd = RegExp(r'(?<=[.!?।])\s+');

/// A text note on a ruled page, with text size, search, highlighting, the
/// learner's own jottings and sharing.
class NoteReader extends ConsumerStatefulWidget {
  const NoteReader({
    super.key,
    required this.noteId,
    required this.title,
    required this.body,
    this.canShare = true,
  });

  final String noteId;
  final String title;
  final String body;

  /// False for paid notes: their text must not leave the app.
  final bool canShare;

  @override
  ConsumerState<NoteReader> createState() => _NoteReaderState();
}

class _NoteReaderState extends ConsumerState<NoteReader> {
  final _search = TextEditingController();
  final _jottings = TextEditingController();
  final _taps = <String, TapGestureRecognizer>{};
  var _highlights = <String>{};
  double _size = _sizes[1];
  bool _searching = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final mark = await NoteMarks.load(widget.noteId);
    final size = await NoteMarks.loadTextSize();
    if (!mounted) return;
    setState(() {
      _highlights = {...mark.highlights};
      _jottings.text = mark.jottings;
      if (_sizes.contains(size)) _size = size!;
    });
  }

  @override
  void dispose() {
    for (final tap in _taps.values) {
      tap.dispose();
    }
    _search.dispose();
    _jottings.dispose();
    super.dispose();
  }

  void _save() => NoteMarks.save(
    widget.noteId,
    NoteMark(highlights: _highlights, jottings: _jottings.text),
  );

  void _toggle(String sentence) {
    vmHaptic(VmHaptic.selection);
    setState(() {
      if (!_highlights.remove(sentence)) _highlights.add(sentence);
    });
    _save();
  }

  void _step(int by) {
    final next = _sizes[(_sizes.indexOf(_size) + by).clamp(0, _sizes.length - 1)];
    setState(() => _size = next);
    NoteMarks.saveTextSize(next);
  }

  int _matches(String query) => query.isEmpty
      ? 0
      : query.allMatches(widget.body.toLowerCase()).length;

  /// One sentence as spans: search hits stand out inside any highlight.
  Iterable<InlineSpan> _sentence(String sentence, String query) sync* {
    final tap = _taps.putIfAbsent(
      sentence,
      () => TapGestureRecognizer()..onTap = () => _toggle(sentence),
    );
    final marked = _highlights.contains(sentence)
        ? VmColors.cyan.withValues(alpha: 0.30)
        : null;
    TextSpan span(String text, Color? background) => TextSpan(
      text: text,
      recognizer: tap,
      style: TextStyle(fontSize: _size, backgroundColor: background),
    );

    final lower = sentence.toLowerCase();
    var from = 0;
    while (query.isNotEmpty) {
      final at = lower.indexOf(query, from);
      if (at < 0) break;
      if (at > from) yield span(sentence.substring(from, at), marked);
      yield span(
        sentence.substring(at, at + query.length),
        VmColors.purple.withValues(alpha: 0.28),
      );
      from = at + query.length;
    }
    if (from < sentence.length) yield span(sentence.substring(from), marked);
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final query = _searching ? _search.text.trim().toLowerCase() : '';
    // Text lines sit on the ruled lines, also with a large system font.
    final scaled = MediaQuery.textScalerOf(context).scale(_size);
    final line = (scaled * 1.75).roundToDouble();
    final style = TextStyle(
      fontSize: _size,
      height: line / scaled,
      color: VmColors.ink,
    );
    final strut = StrutStyle(
      fontSize: _size,
      height: line / scaled,
      forceStrutHeight: true,
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            IconButton(
              tooltip: s.t('Smaller text', 'ചെറിയ അക്ഷരം'),
              icon: const Icon(CupertinoIcons.minus_circle),
              onPressed: _size == _sizes.first ? null : () => _step(-1),
            ),
            IconButton(
              tooltip: s.t('Bigger text', 'വലിയ അക്ഷരം'),
              icon: const Icon(CupertinoIcons.plus_circle),
              onPressed: _size == _sizes.last ? null : () => _step(1),
            ),
            const Spacer(),
            IconButton(
              tooltip: s.t('Search in note', 'നോട്ടിൽ തിരയുക'),
              isSelected: _searching,
              icon: const Icon(CupertinoIcons.search),
              onPressed: () => setState(() {
                _searching = !_searching;
                _search.clear();
              }),
            ),
            if (widget.canShare)
              IconButton(
                tooltip: s.t('Share note', 'നോട്ട് പങ്കിടുക'),
                icon: const Icon(CupertinoIcons.share),
                onPressed: () => SharePlus.instance.share(
                  ShareParams(text: '${widget.title}\n\n${widget.body}'),
                ),
              ),
          ],
        ),
        if (_searching) ...[
          TextField(
            controller: _search,
            autofocus: true,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              hintText: s.t('Find a word', 'ഒരു വാക്ക് തിരയുക'),
              suffixText: query.isEmpty
                  ? null
                  : s.t(
                      '${_matches(query)} found',
                      '${_matches(query)} എണ്ണം',
                    ),
            ),
          ),
          const SizedBox(height: 10),
        ],
        VmNotebookCard(
          spacing: line,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final paragraph in widget.body.split('\n'))
                Text.rich(
                  TextSpan(
                    style: style,
                    children: [
                      for (final (i, sentence)
                          in paragraph.trim().split(_sentenceEnd).indexed) ...[
                        if (i > 0) const TextSpan(text: ' '),
                        ..._sentence(sentence, query),
                      ],
                    ],
                  ),
                  strutStyle: strut,
                ),
              SizedBox(height: line),
              Text(
                s.t('My jottings', 'എന്റെ കുറിപ്പുകൾ'),
                strutStyle: strut,
                style: style.copyWith(
                  color: VmColors.brand,
                  fontWeight: FontWeight.w700,
                ),
              ),
              TextField(
                controller: _jottings,
                onChanged: (_) => _save(),
                minLines: 3,
                maxLines: null,
                maxLength: 2000,
                style: style,
                strutStyle: strut,
                decoration: InputDecoration(
                  hintText: s.t(
                    'Write your own points',
                    'സ്വന്തം പോയിന്റുകൾ എഴുതുക',
                  ),
                  isCollapsed: true,
                  filled: false,
                  counterText: '',
                  border: InputBorder.none,
                  enabledBorder: InputBorder.none,
                  focusedBorder: InputBorder.none,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 6),
        Text(
          s.t(
            'Tap a sentence to highlight it. Marks stay on this phone.',
            'ഹൈലൈറ്റ് ചെയ്യാൻ വാക്യത്തിൽ തൊടുക. അടയാളങ്ങൾ ഈ ഫോണിൽ മാത്രം.',
          ),
          style: TextStyle(fontSize: 12, color: VmColors.muted),
        ),
      ],
    );
  }
}
