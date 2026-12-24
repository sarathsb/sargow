import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../data/partner_api.dart';
import 'promise_text.dart';

import '../../../core/ui/loading.dart';
const kNicknameMax = 12;

/// One-tap names: letters only and short, so they pass the same check.
const kPartnerNameSuggestions = [
  'Sparky', 'Buddy', 'Champ', 'Star', 'Genie', 'Nova', 'Coco', 'Lucky',
];

/// Pick a study partner and name it. Names are 1 to 12 letters (English or
/// Malayalam); the server checks them again and may refuse rude words.
class PartnerScreen extends ConsumerStatefulWidget {
  const PartnerScreen({super.key});

  @override
  ConsumerState<PartnerScreen> createState() => _PartnerScreenState();
}

class _PartnerScreenState extends ConsumerState<PartnerScreen> {
  final _name = TextEditingController();
  PartnerKind? _kind;
  String? _trigger;
  int? _minutes;
  bool _promiseLoaded = false;
  bool _promiseBusy = false;
  String? _promiseError;
  bool _loadedCurrent = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  String _problemText(AppStrings s, NicknameProblem p) => switch (p) {
    NicknameProblem.empty => s.t('Give your partner a name.', 'പാർട്ണർക്ക് ഒരു പേര് നൽകൂ.'),
    NicknameProblem.tooLong => s.t(
      'Names can have up to $kNicknameMax letters.',
      'പേരിൽ പരമാവധി $kNicknameMax അക്ഷരങ്ങൾ മാത്രം.',
    ),
    NicknameProblem.badCharacters => s.t(
      'Use letters only, no numbers or symbols.',
      'അക്ഷരങ്ങൾ മാത്രം ഉപയോഗിക്കുക; അക്കങ്ങളോ ചിഹ്നങ്ങളോ വേണ്ട.',
    ),
    NicknameProblem.notAllowed => s.t(
      'That name cannot be used. Try a kind one.',
      'ആ പേര് ഉപയോഗിക്കാനാകില്ല. നല്ല ഒരു പേര് നോക്കൂ.',
    ),
    NicknameProblem.other => s.t(
      'Could not save. Check your connection and try again.',
      'സേവ് ചെയ്യാനായില്ല. കണക്ഷൻ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.',
    ),
  };

  Future<void> _save() async {
    if (_busy) return;
    final s = ref.read(appStringsProvider);
    final kind = _kind;
    final name = _name.text.trim();
    if (kind == null) {
      setState(() => _error = s.t('Pick a partner first.', 'ആദ്യം ഒരു പാർട്ണറെ തിരഞ്ഞെടുക്കൂ.'));
      return;
    }
    if (name.isEmpty) {
      setState(() => _error = _problemText(s, NicknameProblem.empty));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(partnerApiProvider).save(kind, name);
      ref.invalidate(partnerProvider);
      if (mounted) context.pop();
    } catch (e) {
      if (!mounted) return;
      setState(
        () => _error = _problemText(s, nicknameProblemFrom(e) ?? NicknameProblem.other),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _savePromise({required bool clear}) async {
    if (_promiseBusy) return;
    final s = ref.read(appStringsProvider);
    if (!clear && (_trigger == null || _minutes == null)) {
      setState(() => _promiseError = s.t('Pick when and for how long.', 'എപ്പോൾ, എത്ര നേരം എന്ന് തിരഞ്ഞെടുക്കൂ.'));
      return;
    }
    setState(() {
      _promiseBusy = true;
      _promiseError = null;
    });
    try {
      final api = ref.read(partnerApiProvider);
      if (clear) {
        await api.clearPromise();
        _trigger = null;
        _minutes = null;
      } else {
        await api.savePromise(_trigger!, _minutes!);
      }
      ref.invalidate(partnerProvider);
    } catch (_) {
      if (mounted) setState(() => _promiseError = _problemText(s, NicknameProblem.other));
    } finally {
      if (mounted) setState(() => _promiseBusy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final current = ref.watch(partnerProvider);
    if (!_promiseLoaded && current.hasValue) {
      _promiseLoaded = true;
      _trigger = current.value?.promise?.trigger;
      _minutes = current.value?.promise?.minutes;
    }
    // Start from the current partner once, so renaming keeps the choice.
    final loaded = current.valueOrNull?.partner;
    if (!_loadedCurrent && loaded != null) {
      _loadedCurrent = true;
      _kind = loaded.kind;
      _name.text = loaded.nickname;
    }
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Your study partner', 'നിങ്ങളുടെ സ്റ്റഡി പാർട്ണർ'))),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text(
              s.t(
                'Choose a partner. It grows as you keep your streak going.',
                'ഒരു പാർട്ണറെ തിരഞ്ഞെടുക്കൂ. നിങ്ങളുടെ സ്ട്രീക്ക് തുടരുമ്പോൾ അത് വളരും.',
              ),
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            const SizedBox(height: 14),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [
                for (final k in PartnerKind.values)
                  ChoiceChip(
                    key: Key('partner-kind-${k.code}'),
                    selected: _kind == k,
                    onSelected: _busy
                        ? null
                        : (_) => setState(() {
                              _kind = k;
                              // Nothing to type for the common case.
                              if (_name.text.trim().isEmpty) {
                                _name.text = kPartnerNameSuggestions.first;
                              }
                            }),
                    label: Text('${k.emoji}  ${s.ml ? k.nameMl : k.nameEn}'),
                  ),
              ],
            ),
            const SizedBox(height: 18),
            Text(s.t('Pick a name', 'ഒരു പേര് തിരഞ്ഞെടുക്കൂ'),
                style: Theme.of(context).textTheme.titleSmall),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final n in kPartnerNameSuggestions)
                  ChoiceChip(
                    key: Key('partner-name-$n'),
                    label: Text(n),
                    selected: _name.text.trim() == n,
                    onSelected: _busy ? null : (_) => setState(() => _name.text = n),
                  ),
              ],
            ),
            const SizedBox(height: 14),
            TextField(
              key: const Key('partner-name'),
              onChanged: (_) => setState(() {}),
              controller: _name,
              enabled: !_busy,
              maxLength: kNicknameMax,
              textCapitalization: TextCapitalization.words,
              decoration: InputDecoration(
                labelText: s.t('Or type your own name', 'അല്ലെങ്കിൽ സ്വന്തം പേര് നൽകൂ'),
                helperText: s.t(
                  'Only you and your squad can see it.',
                  'നിങ്ങൾക്കും നിങ്ങളുടെ സ്ക്വാഡിനും മാത്രമേ ഇത് കാണാനാകൂ.',
                ),
              ),
            ),
            const SizedBox(height: 12),
            FilledButton(
              key: const Key('partner-save'),
              onPressed: _busy ? null : _save,
              child: VmBusy(busy: _busy, child: Text(_busy ? s.t('Saving…', 'സേവ് ചെയ്യുന്നു…') : s.t('Save', 'സേവ് ചെയ്യുക'))),
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, style: TextStyle(color: VmColors.danger)),
            ],
            const Divider(height: 36),
            Text(s.t('My study promise', 'എന്റെ പഠന വാഗ്ദാനം'), style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 4),
            Text(
              s.t(
                'A plan that sticks: pick when, and for how long.',
                'നിലനിൽക്കുന്ന ഒരു പദ്ധതി: എപ്പോൾ, എത്ര നേരം എന്ന് തിരഞ്ഞെടുക്കൂ.',
              ),
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final t in kPromiseTriggers)
                  ChoiceChip(
                    key: Key('promise-when-$t'),
                    selected: _trigger == t,
                    label: Text(promiseTriggerLabel(s, t)),
                    onSelected: _promiseBusy ? null : (_) => setState(() => _trigger = t),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              children: [
                for (final m in kPromiseMinutes)
                  ChoiceChip(
                    key: Key('promise-min-$m'),
                    selected: _minutes == m,
                    label: Text(s.t('$m min', '$m മിനിറ്റ്')),
                    onSelected: _promiseBusy ? null : (_) => setState(() => _minutes = m),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: FilledButton(
                    key: const Key('promise-save'),
                    onPressed: _promiseBusy ? null : () => _savePromise(clear: false),
                    child: Text(s.t('Make my promise', 'വാഗ്ദാനം ചെയ്യുക')),
                  ),
                ),
                if (current.valueOrNull?.promise != null) ...[
                  const SizedBox(width: 8),
                  TextButton(
                    key: const Key('promise-clear'),
                    onPressed: _promiseBusy ? null : () => _savePromise(clear: true),
                    child: Text(s.t('Take back', 'പിൻവലിക്കുക')),
                  ),
                ],
              ],
            ),
            if (_promiseError != null) ...[
              const SizedBox(height: 12),
              Text(_promiseError!, style: TextStyle(color: VmColors.danger)),
            ],
          ],
        ),
      ),
    );
  }
}
