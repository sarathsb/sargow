import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../partner/data/partner_api.dart';
import '../application/diary_pin.dart';
import '../data/diary_api.dart';
import '../../../core/ui/loading.dart';

/// The learner's private diary, behind a 4-digit PIN kept on this phone.
class DiaryScreen extends ConsumerStatefulWidget {
  const DiaryScreen({super.key, this.now});

  /// For tests; defaults to the real clock.
  final DateTime? now;

  @override
  ConsumerState<DiaryScreen> createState() => _DiaryScreenState();
}

class _DiaryScreenState extends ConsumerState<DiaryScreen> {
  bool? _hasPin;

  @override
  void initState() {
    super.initState();
    _check();
  }

  Future<void> _check() async {
    final has = await ref.read(diaryPinStoreProvider).hasPin();
    if (mounted) setState(() => _hasPin = has);
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final unlocked = ref.watch(diaryUnlockedProvider);
    final Widget body;
    if (_hasPin == null) {
      body = const VmLoading();
    } else if (!_hasPin!) {
      body = _PinForm(
        key: const Key('diary-set-pin'),
        setting: true,
        onDone: () {
          ref.read(diaryUnlockedProvider.notifier).state = true;
          setState(() => _hasPin = true);
        },
      );
    } else if (!unlocked) {
      body = _PinForm(
        key: const Key('diary-enter-pin'),
        setting: false,
        onDone: () => ref.read(diaryUnlockedProvider.notifier).state = true,
      );
    } else {
      body = _Pages(now: widget.now ?? DateTime.now());
    }
    return Scaffold(
      appBar: AppBar(title: Text(s.t('My diary', 'എന്റെ ഡയറി'))),
      body: SafeArea(child: body),
    );
  }
}

class _PinForm extends ConsumerStatefulWidget {
  const _PinForm({super.key, required this.setting, required this.onDone});
  final bool setting;
  final VoidCallback onDone;

  @override
  ConsumerState<_PinForm> createState() => _PinFormState();
}

class _PinFormState extends ConsumerState<_PinForm> {
  final _pin = TextEditingController();
  final _again = TextEditingController();
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _pin.dispose();
    _again.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    final s = ref.read(appStringsProvider);
    final store = ref.read(diaryPinStoreProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (widget.setting) {
        if (!DiaryPinStore.isValid(_pin.text)) {
          setState(() => _error = s.t('The PIN is 4 digits.', 'PIN 4 അക്കങ്ങളാണ്.'));
          return;
        }
        if (_pin.text != _again.text) {
          setState(() => _error = s.t('The two PINs do not match.', 'രണ്ട് PIN-ഉം ഒന്നല്ല.'));
          return;
        }
        await store.setPin(_pin.text);
        widget.onDone();
      } else {
        if (store.waitLeft() != null) {
          setState(() => _error = s.t('Too many tries. Wait a minute.', 'കൂടുതൽ ശ്രമങ്ങൾ. ഒരു മിനിറ്റ് കാത്തിരിക്കൂ.'));
          return;
        }
        if (await store.verify(_pin.text)) {
          widget.onDone();
        } else {
          setState(() => _error = s.t('That PIN is not right.', 'ആ PIN ശരിയല്ല.'));
          _pin.clear();
        }
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return ListView(
      padding: const EdgeInsets.all(24),
      children: [
        const Text('🔒', style: TextStyle(fontSize: 40)),
        const SizedBox(height: 8),
        Text(
          widget.setting
              ? s.t(
                  'Make a 4-digit PIN. Your diary is private: no parent or teacher can read it.',
                  '4 അക്ക PIN ഉണ്ടാക്കൂ. നിങ്ങളുടെ ഡയറി സ്വകാര്യമാണ്: രക്ഷിതാക്കൾക്കോ അധ്യാപകർക്കോ വായിക്കാനാകില്ല.',
                )
              : s.t('Enter your PIN to open your diary.', 'ഡയറി തുറക്കാൻ PIN നൽകൂ.'),
        ),
        const SizedBox(height: 16),
        TextField(
          key: const Key('diary-pin'),
          controller: _pin,
          obscureText: true,
          keyboardType: TextInputType.number,
          maxLength: 4,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
          decoration: InputDecoration(labelText: s.t('PIN', 'PIN')),
        ),
        if (widget.setting)
          TextField(
            key: const Key('diary-pin-again'),
            controller: _again,
            obscureText: true,
            keyboardType: TextInputType.number,
            maxLength: 4,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            decoration: InputDecoration(labelText: s.t('Repeat the PIN', 'PIN ആവർത്തിക്കുക')),
          ),
        const SizedBox(height: 8),
        FilledButton(
          key: const Key('diary-pin-go'),
          onPressed: _busy ? null : _submit,
          child: VmBusy(busy: _busy, child: Text(widget.setting ? s.t('Set PIN', 'PIN സജ്ജമാക്കുക') : s.t('Open', 'തുറക്കുക'))),
        ),
        if (_error != null) ...[
          const SizedBox(height: 12),
          Text(_error!, style: TextStyle(color: VmColors.danger)),
        ],
      ],
    );
  }
}

class _Pages extends ConsumerStatefulWidget {
  const _Pages({required this.now});
  final DateTime now;

  @override
  ConsumerState<_Pages> createState() => _PagesState();
}

class _PagesState extends ConsumerState<_Pages> {
  final _learned = TextEditingController();
  final _hard = TextEditingController();
  final _good = TextEditingController();
  bool _filled = false;
  bool _busy = false;
  String? _message;
  bool _isError = false;

  @override
  void dispose() {
    _learned.dispose();
    _hard.dispose();
    _good.dispose();
    super.dispose();
  }

  String get _today => istDateString(widget.now);

  Future<void> _save() async {
    if (_busy) return;
    final s = ref.read(appStringsProvider);
    if ([_learned, _hard, _good].every((c) => c.text.trim().isEmpty)) {
      setState(() {
        _isError = true;
        _message = s.t('Write at least one answer.', 'ഒരു ഉത്തരമെങ്കിലും എഴുതൂ.');
      });
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await ref.read(diaryApiProvider).save(
        _today,
        learned: _learned.text,
        hard: _hard.text,
        good: _good.text,
      );
      ref.invalidate(diaryPagesProvider);
      final name = ref.read(partnerProvider).valueOrNull?.partner?.nickname;
      if (mounted) {
        setState(() {
          _isError = false;
          _message = name == null || name.isEmpty
              ? s.t('Saved. Thank you for sharing.', 'സേവ് ചെയ്തു. പങ്കുവെച്ചതിന് നന്ദി.')
              : s.t(
                  '$name: Thank you for telling me. I am proud of you!',
                  '$name: എന്നോട് പറഞ്ഞതിന് നന്ദി. എനിക്ക് നിന്നെ ഓർത്ത് അഭിമാനമുണ്ട്!',
                );
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _isError = true;
          _message = s.t('Could not save. Try again.', 'സേവ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കൂ.');
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final pages = ref.watch(diaryPagesProvider);
    // Keep the partner loaded so it can answer in its own name.
    ref.watch(partnerProvider);
    final list = pages.valueOrNull;
    if (!_filled && list != null) {
      _filled = true;
      for (final p in list) {
        if (p.date == _today) {
          _learned.text = p.learned ?? '';
          _hard.text = p.hard ?? '';
          _good.text = p.good ?? '';
        }
      }
    }
    Widget field(String key, TextEditingController c, String label) => Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextField(
        key: Key(key),
        controller: c,
        enabled: !_busy,
        maxLength: kDiaryMax,
        maxLines: 3,
        minLines: 2,
        textCapitalization: TextCapitalization.sentences,
        decoration: InputDecoration(labelText: label),
      ),
    );
    final past = [
      for (final p in list ?? const <DiaryPage>[])
        if (p.date != _today) p,
    ];
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text(_today, style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 12),
        field('diary-learned', _learned, s.t('What did I learn today?', 'ഇന്ന് ഞാൻ എന്ത് പഠിച്ചു?')),
        field('diary-hard', _hard, s.t('What was hard?', 'എന്താണ് ബുദ്ധിമുട്ടായത്?')),
        field('diary-good', _good, s.t('One good thing', 'ഒരു നല്ല കാര്യം')),
        FilledButton(
          key: const Key('diary-save'),
          onPressed: _busy ? null : _save,
          child: VmBusy(busy: _busy, child: Text(s.t('Save', 'സേവ് ചെയ്യുക'))),
        ),
        if (_message != null) ...[
          const SizedBox(height: 12),
          Text(
            _message!,
            key: const Key('diary-message'),
            style: TextStyle(color: _isError ? VmColors.danger : VmColors.brand),
          ),
        ],
        if (pages.hasError) ...[
          const SizedBox(height: 12),
          Text(s.t('Could not load your earlier pages.', 'മുൻപത്തെ പേജുകൾ ലോഡ് ചെയ്യാനായില്ല.')),
          TextButton(
            onPressed: () => ref.invalidate(diaryPagesProvider),
            child: Text(s.t('Retry', 'വീണ്ടും ശ്രമിക്കുക')),
          ),
        ],
        if (past.isNotEmpty) ...[
          const Divider(height: 32),
          Text(s.t('Earlier pages', 'മുൻപത്തെ പേജുകൾ'), style: Theme.of(context).textTheme.titleSmall),
          for (final p in past)
            Card(
              key: Key('diary-page-${p.date}'),
              margin: const EdgeInsets.only(top: 8),
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(p.date, style: Theme.of(context).textTheme.labelLarge),
                    if (p.learned != null) Text('📘 ${p.learned}'),
                    if (p.hard != null) Text('💪 ${p.hard}'),
                    if (p.good != null) Text('🌟 ${p.good}'),
                  ],
                ),
              ),
            ),
        ],
      ],
    );
  }
}
