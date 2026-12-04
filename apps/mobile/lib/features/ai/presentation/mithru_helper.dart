import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../learn/data/learn_repository.dart';
import '../../read_aloud/read_aloud.dart';
import '../../study_material/data/material_kind.dart';
import '../../study_material/presentation/viewers/material_opener.dart';
import '../data/doubt_api.dart';
import '../data/photo_reader.dart';
import '../data/voice_input.dart';

const _maxDoubt = 500;

/// Mithru without an AI model: finds Sargow notes and past questions for a
/// doubt, and offers the study tools the app already has.
class MithruHelper extends ConsumerStatefulWidget {
  const MithruHelper({super.key, this.trackSlug, this.topicId});

  /// Set when opened from a chapter.
  final String? trackSlug;
  final String? topicId;

  @override
  ConsumerState<MithruHelper> createState() => _MithruHelperState();
}

class _MithruHelperState extends ConsumerState<MithruHelper> {
  final _doubt = TextEditingController();
  DoubtResults? _results;
  Map<String, dynamic>? _sheet;
  String _asked = '';
  bool _loading = false;
  bool _failed = false;

  /// Only the newest search may write its answer.
  int _run = 0;

  bool _listening = false;
  late final VoiceInput _voice = ref.read(voiceInputProvider);

  /// Why the microphone or camera gave nothing.
  String? _notice;

  @override
  void initState() {
    super.initState();
    Future.microtask(_loadSheet);
  }

  @override
  void dispose() {
    if (_listening) _voice.stop();
    _doubt.dispose();
    super.dispose();
  }

  Future<void> _loadSheet() async {
    final topicId = widget.topicId;
    if (topicId == null) return;
    try {
      final materials =
          await ref.read(learnRepositoryProvider).chapterMaterials(topicId);
      if (mounted) setState(() => _sheet = revisionSheetOf(materials));
    } catch (_) {
      // Summarise is only a shortcut; the chapter screen shows load errors.
    }
  }

  void ask(String text) {
    var q = text.trim();
    if (q.length > _maxDoubt) q = q.substring(0, _maxDoubt);
    if (q.isEmpty) return;
    FocusScope.of(context).unfocus();
    _asked = q;
    _notice = null;
    _search();
  }

  Future<void> _speak() async {
    if (_listening) {
      await _voice.stop();
      return;
    }
    final s = ref.read(appStringsProvider);
    setState(() {
      _listening = true;
      _notice = null;
    });
    final heard = await _voice.listen(s.ml ? 'ml_IN' : 'en_IN');
    if (!mounted) return;
    setState(() {
      _listening = false;
      if (heard == null || heard.trim().isEmpty) {
        _notice = s.t(
          'Could not hear you. Check the microphone permission, or type.',
          'കേൾക്കാനായില്ല. മൈക്രോഫോൺ അനുമതി പരിശോധിക്കുക, അല്ലെങ്കിൽ എഴുതുക.',
        );
      }
    });
    if (heard == null || heard.trim().isEmpty) return;
    _doubt.text = heard.trim();
    ask(heard);
  }

  Future<void> _photo() async {
    final s = ref.read(appStringsProvider);
    final camera = await showModalBottomSheet<bool>(
      context: context,
      showDragHandle: true,
      builder: (sheet) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(CupertinoIcons.camera),
              title: Text(s.t('Camera', 'ക്യാമറ')),
              onTap: () => Navigator.pop(sheet, true),
            ),
            ListTile(
              leading: const Icon(CupertinoIcons.photo),
              title: Text(s.t('Gallery', 'ഗാലറി')),
              onTap: () => Navigator.pop(sheet, false),
            ),
          ],
        ),
      ),
    );
    if (camera == null || !mounted) return;
    setState(() => _notice = null);
    try {
      final text = await ref.read(photoReaderProvider).read(camera: camera);
      if (!mounted || text == null) return;
      if (text.isEmpty) {
        setState(() => _notice = s.t(
              'Could not read English text in this photo.',
              'ഈ ഫോട്ടോയിലെ ഇംഗ്ലീഷ് എഴുത്ത് വായിക്കാനായില്ല.',
            ));
        return;
      }
      // Left in the box so a wrong reading can be fixed before searching.
      _doubt.text =
          text.length > _maxDoubt ? text.substring(0, _maxDoubt) : text;
    } catch (_) {
      if (!mounted) return;
      setState(() => _notice = s.t(
            'Could not open the camera or photo. Check the permission.',
            'ക്യാമറയോ ഫോട്ടോയോ തുറക്കാനായില്ല. അനുമതി പരിശോധിക്കുക.',
          ));
    }
  }

  Future<void> _search() async {
    final run = ++_run;
    setState(() {
      _loading = true;
      _failed = false;
      _results = null;
    });
    try {
      final results = await ref
          .read(doubtApiProvider)
          .search(_asked, topicId: widget.topicId);
      if (!mounted || run != _run) return;
      setState(() {
        _results = results;
        _loading = false;
      });
    } catch (_) {
      if (!mounted || run != _run) return;
      setState(() {
        _failed = true;
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final results = _results;
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
      children: [
        TextField(
          controller: _doubt,
          minLines: 1,
          maxLines: 4,
          textInputAction: TextInputAction.search,
          onSubmitted: ask,
          decoration: InputDecoration(
            hintText: s.t('Type your doubt', 'സംശയം ഇവിടെ എഴുതുക'),
            suffixIcon: !_voice.available
                ? null
                : IconButton(
                    tooltip: _listening
                        ? s.t('Stop listening', 'നിർത്തുക')
                        : s.t('Speak your doubt', 'സംശയം പറയുക'),
                    onPressed: _speak,
                    icon: Icon(
                      _listening
                          ? CupertinoIcons.stop_circle
                          : CupertinoIcons.mic,
                      color: _listening ? VmColors.danger : VmColors.brand,
                    ),
                  ),
          ),
        ),
        if (_notice != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(_notice!, style: TextStyle(color: VmColors.danger)),
          ),
        const SizedBox(height: 10),
        FilledButton.icon(
          onPressed: () => ask(_doubt.text),
          icon: const Icon(CupertinoIcons.search),
          label: Text(s.t('Search', 'തിരയുക')),
        ),
        if (ref.watch(photoReaderProvider).available)
          TextButton.icon(
            onPressed: _photo,
            icon: const Icon(CupertinoIcons.camera),
            label: Text(s.t('Photo of a question', 'ചോദ്യത്തിന്റെ ഫോട്ടോ')),
          ),
        const SizedBox(height: 8),
        Text(
          s.t(
            "Answers come from Sargow's notes and past papers, not an AI.",
            'ഉത്തരങ്ങൾ Sargow നോട്ടുകളിൽ നിന്നും മുൻ ചോദ്യപേപ്പറുകളിൽ നിന്നുമാണ്, എ.ഐ അല്ല.',
          ),
          style: TextStyle(color: VmColors.muted, fontSize: 12),
        ),
        const SizedBox(height: 12),
        _shortcuts(s),
        const SizedBox(height: 16),
        if (_loading) const VmSkeleton(height: 72, radius: 14),
        if (_failed) ...[
          Text(s.t(
            'Could not search. Check your connection.',
            'തിരയാനായില്ല. കണക്ഷൻ പരിശോധിക്കുക.',
          )),
          TextButton(
            onPressed: _search,
            child: Text(s.t('Retry', 'വീണ്ടും ശ്രമിക്കുക')),
          ),
        ],
        if (results != null && results.isEmpty)
          Text(s.t(
            'Nothing found. Try fewer or different words.',
            'ഒന്നും കണ്ടെത്തിയില്ല. മറ്റ് വാക്കുകൾ ഉപയോഗിച്ച് നോക്കൂ.',
          )),
        if (results != null) ...[
          for (final m in results.materials) _material(s, m),
          for (final q in results.questions) _question(s, q),
        ],
      ],
    );
  }

  Widget _shortcuts(AppStrings s) {
    final topicId = widget.topicId;
    final sheet = _sheet;
    Widget chip(IconData icon, String label, VoidCallback onTap) => ActionChip(
          avatar: Icon(icon, size: 16, color: VmColors.brand),
          label: Text(label),
          onPressed: onTap,
        );
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        if (topicId != null && widget.trackSlug != null)
          chip(
            CupertinoIcons.pencil,
            s.t('Practise this chapter', 'ഈ അധ്യായം പരിശീലിക്കുക'),
            () => context.push('/chapter/${widget.trackSlug}/$topicId'),
          ),
        if (sheet != null)
          chip(
            CupertinoIcons.doc_chart,
            s.t('Summarise', 'ചുരുക്കം'),
            () => openMaterial(
              context,
              ref,
              id: sheet['id'].toString(),
              title: vmLocalized(sheet['title'], ml: s.ml),
            ),
          ),
        chip(
          CupertinoIcons.chart_bar,
          s.t('Weak chapters', 'ദുർബല അധ്യായങ്ങൾ'),
          () => context.push('/progress'),
        ),
        chip(
          CupertinoIcons.calendar,
          s.t('Study plan', 'പഠന പദ്ധതി'),
          () => context.push('/planner'),
        ),
      ],
    );
  }

  Widget _material(AppStrings s, Map<String, dynamic> m) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: VmCard(
          radius: 12,
          onTap: () => context.push('/materials/${m['id']}'),
          child: Row(
            children: [
              Icon(
                iconForKind(MaterialKind.fromJson(m)),
                color: VmColors.brand,
              ),
              const SizedBox(width: 12),
              Expanded(child: Text(vmLocalized(m['title'], ml: s.ml))),
              if (m['isPremium'] == true)
                const Icon(CupertinoIcons.lock, size: 16),
            ],
          ),
        ),
      );

  Widget _question(AppStrings s, Map<String, dynamic> q) {
    final stem = vmLocalized(q['stem'], ml: s.ml);
    final explanation = q['explanation'] == null
        ? ''
        : vmLocalized(q['explanation'], ml: s.ml);
    final year = Text(
      s.t('Past paper ${q['year']}', 'മുൻ ചോദ്യപേപ്പർ ${q['year']}'),
      style: TextStyle(color: VmColors.muted, fontSize: 12),
    );
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Card(
        key: ValueKey(q['id']),
        margin: EdgeInsets.zero,
        child: q['locked'] == true
            ? ListTile(
                title: Text(stem),
                subtitle: year,
                trailing: const Icon(CupertinoIcons.lock, size: 16),
                onTap: () => context.push('/premium'),
              )
            : ExpansionTile(
                title: Text(stem),
                subtitle: year,
                childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                expandedCrossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(explanation.isEmpty
                      ? s.t(
                          'No explanation yet.',
                          'വിശദീകരണം ഇതുവരെ ഇല്ല.',
                        )
                      : explanation),
                  ReadAloudButton(text: '$stem. $explanation'),
                ],
              ),
      ),
    );
  }
}
