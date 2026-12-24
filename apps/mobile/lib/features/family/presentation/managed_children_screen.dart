import 'package:dio/dio.dart' show DioException;
import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/session/app_restart.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/toast.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../auth/application/sign_out.dart';
import '../../offline/offline_sync.dart';
import '../application/roles_provider.dart';
import '../data/family_api.dart';
import '../data/managed_api.dart';
import 'birth_year_sheet.dart';
import 'consent_block.dart';

import '../../../core/ui/loading.dart';
/// Children aged 2 to 10 can have a profile run by a parent (FR-AUTH-06).
const kMinChildAge = 2;
const kMaxChildAge = 10;

/// Birth years a parent can pick, youngest first.
List<int> childBirthYears({DateTime? now}) {
  final year = (now ?? DateTime.now()).year;
  return [for (var age = kMinChildAge; age <= kMaxChildAge; age++) year - age];
}

final managedChildrenProvider = FutureProvider.autoDispose<List<ManagedChild>>(
  (ref) => ref.watch(managedApiProvider).list(),
);

final pinStatusProvider = FutureProvider.autoDispose<PinStatus>(
  (ref) => ref.watch(managedApiProvider).pinStatus(),
);

int? _status(Object e) => e is DioException ? e.response?.statusCode : null;

/// What to tell the person when a PIN or profile call fails.
String managedErrorText(AppStrings s, Object e) {
  final code = apiErrorCode(e);
  return switch (code) {
    'PIN_LOCKED' => s.t(
      'Too many wrong PINs. Try again in 15 minutes.',
      'തെറ്റായ PIN ഒരുപാട് തവണ. 15 മിനിറ്റിനു ശേഷം ശ്രമിക്കുക.',
    ),
    'PIN_TOO_EASY' => s.t(
      'Choose a PIN that is not all the same digit or a straight run like 1234.',
      'ഒരേ അക്കങ്ങളോ 1234 പോലുള്ള തുടർച്ചയോ അല്ലാത്ത PIN തിരഞ്ഞെടുക്കുക.',
    ),
    'PIN_FORMAT' => s.t(
      'The PIN must be 4 to 6 digits.',
      'PIN 4 മുതൽ 6 വരെ അക്കങ്ങൾ ആയിരിക്കണം.',
    ),
    'CHILD_AGE_OUT_OF_RANGE' => s.t(
      'Child profiles are for ages 2 to 10.',
      'കുട്ടികളുടെ പ്രൊഫൈൽ 2 മുതൽ 10 വയസ്സ് വരെ.',
    ),
    _ =>
      _status(e) == 401
          ? s.t('Wrong PIN.', 'തെറ്റായ PIN.')
          : s.t(
              'Something went wrong. Try again.',
              'എന്തോ പിഴച്ചു. വീണ്ടും ശ്രമിക്കുക.',
            ),
  };
}

/// The phone now belongs to somebody else: forget what the last profile left
/// behind, keep the new tokens and start the app afresh.
Future<void> finishProfileSwitch(
  BuildContext context,
  WidgetRef ref,
  ProfileTokens tokens,
) async {
  ref.read(forgetLearnerDataProvider)();
  await ref.read(activeRoleProvider.notifier).clear();
  final session = ref.read(sessionProvider.notifier);
  await session.clearOnboardingDoneLocally();
  await session.setAuthenticated(
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  );
  if (context.mounted) AppRestart.restart(context);
}

/// Answers waiting to be sent belong to the profile being left: send them now,
/// without holding up the switch for long.
Future<void> sendWaitingAnswers(WidgetRef ref) async {
  try {
    await ref
        .read(offlineSyncProvider)
        .syncAll()
        .timeout(const Duration(seconds: 3));
  } catch (_) {
    // Offline or slow: they are dropped with the rest of the profile's data.
  }
}

/// PIN entry: [onSubmit] returns an error text to show, or null when done.
class PinDialog extends ConsumerStatefulWidget {
  const PinDialog({
    super.key,
    required this.title,
    required this.body,
    required this.onSubmit,
  });

  final String title;
  final String body;
  final Future<String?> Function(String pin) onSubmit;

  @override
  ConsumerState<PinDialog> createState() => _PinDialogState();
}

class _PinDialogState extends ConsumerState<PinDialog> {
  final _pin = TextEditingController();
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _pin.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy || _pin.text.length < 4) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final error = await widget.onSubmit(_pin.text);
    if (!mounted) return;
    if (error == null) {
      Navigator.pop(context, true);
      return;
    }
    setState(() {
      _busy = false;
      _error = error;
      _pin.clear();
    });
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return AlertDialog(
      title: Text(widget.title),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(widget.body),
          const SizedBox(height: 12),
          _PinField(
            fieldKey: const ValueKey('pin-field'),
            label: s.t('PIN', 'PIN'),
            controller: _pin,
            enabled: !_busy,
            onDone: _submit,
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(_error!, style: TextStyle(color: VmColors.danger)),
          ],
        ],
      ),
      actions: [
        TextButton(
          onPressed: _busy ? null : () => Navigator.pop(context, false),
          child: VmBusy(busy: _busy, child: Text(s.t('Cancel', 'റദ്ദാക്കുക'))),
        ),
        FilledButton(
          key: const ValueKey('pin-submit'),
          onPressed: _busy ? null : _submit,
          child: VmBusy(busy: _busy, child: Text(s.t('Continue', 'തുടരുക'))),
        ),
      ],
    );
  }
}

class _PinField extends StatelessWidget {
  const _PinField({
    required this.fieldKey,
    required this.label,
    required this.controller,
    this.enabled = true,
    this.onDone,
  });

  final Key fieldKey;
  final String label;
  final TextEditingController controller;
  final bool enabled;
  final VoidCallback? onDone;

  @override
  Widget build(BuildContext context) => TextField(
    key: fieldKey,
    controller: controller,
    enabled: enabled,
    obscureText: true,
    keyboardType: TextInputType.number,
    maxLength: 6,
    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
    onSubmitted: (_) => onDone?.call(),
    decoration: InputDecoration(
      labelText: label,
      counterText: '',
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
    ),
  );
}

/// Sets the parent PIN, or changes it (then the current PIN is asked too).
Future<bool> showSetPinDialog(
  BuildContext context,
  WidgetRef ref, {
  required bool changing,
}) async {
  final done = await showDialog<bool>(
    context: context,
    barrierDismissible: false,
    builder: (_) => _SetPinDialog(changing: changing),
  );
  return done == true;
}

class _SetPinDialog extends ConsumerStatefulWidget {
  const _SetPinDialog({required this.changing});
  final bool changing;

  @override
  ConsumerState<_SetPinDialog> createState() => _SetPinDialogState();
}

class _SetPinDialogState extends ConsumerState<_SetPinDialog> {
  final _current = TextEditingController();
  final _password = TextEditingController();
  bool _forgot = false;
  final _pin = TextEditingController();
  final _again = TextEditingController();
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _current.dispose();
    _password.dispose();
    _pin.dispose();
    _again.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final s = ref.read(appStringsProvider);
    if (_busy) return;
    if (_pin.text != _again.text) {
      setState(
        () => _error = s.t(
          'The two PINs do not match.',
          'രണ്ട് PIN-ഉം ഒത്തുപോകുന്നില്ല.',
        ),
      );
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await runAsAdult(
        context,
        () => ref
            .read(managedApiProvider)
            .setPin(
              _pin.text,
              currentPin: widget.changing && !_forgot ? _current.text : null,
              password: widget.changing && _forgot ? _password.text : null,
            ),
      );
      ref.invalidate(pinStatusProvider);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = managedErrorText(s, e);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return AlertDialog(
      title: Text(
        widget.changing
            ? s.t('Change parent PIN', 'പാരന്റ് PIN മാറ്റുക')
            : s.t('Set a parent PIN', 'പാരന്റ് PIN സജ്ജമാക്കുക'),
      ),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              s.t(
                'You need this PIN to leave a child profile and get back to your own. 4 to 6 digits.',
                'കുട്ടിയുടെ പ്രൊഫൈലിൽ നിന്ന് നിങ്ങളുടെ പ്രൊഫൈലിലേക്ക് മടങ്ങാൻ ഈ PIN വേണം. 4 മുതൽ 6 വരെ അക്കങ്ങൾ.',
              ),
            ),
            const SizedBox(height: 12),
            if (widget.changing) ...[
              if (_forgot)
                TextField(
                  key: const ValueKey('pin-password'),
                  controller: _password,
                  enabled: !_busy,
                  obscureText: true,
                  decoration: InputDecoration(
                    labelText: s.t(
                      'Your account password',
                      'നിങ്ങളുടെ അക്കൗണ്ട് പാസ്‌വേഡ്',
                    ),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                )
              else
                _PinField(
                  fieldKey: const ValueKey('pin-current'),
                  label: s.t('Current PIN', 'ഇപ്പോഴത്തെ PIN'),
                  controller: _current,
                  enabled: !_busy,
                ),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(
                  key: const ValueKey('pin-forgot'),
                  onPressed: _busy
                      ? null
                      : () => setState(() => _forgot = !_forgot),
                  child: VmBusy(busy: _busy, child: Text(
                    _forgot
                        ? s.t(
                            'Use my current PIN',
                            'ഇപ്പോഴത്തെ PIN ഉപയോഗിക്കാം',
                          )
                        : s.t(
                            'Forgot the PIN? Use my password',
                            'PIN മറന്നോ? പാസ്‌വേഡ് ഉപയോഗിക്കാം',
                          ),
                  )),
                ),
              ),
            ],
            _PinField(
              fieldKey: const ValueKey('pin-new'),
              label: s.t('New PIN', 'പുതിയ PIN'),
              controller: _pin,
              enabled: !_busy,
            ),
            const SizedBox(height: 8),
            _PinField(
              fieldKey: const ValueKey('pin-repeat'),
              label: s.t('Repeat the PIN', 'PIN ആവർത്തിക്കുക'),
              controller: _again,
              enabled: !_busy,
              onDone: _save,
            ),
            if (_error != null) ...[
              const SizedBox(height: 8),
              Text(_error!, style: TextStyle(color: VmColors.danger)),
            ],
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: _busy ? null : () => Navigator.pop(context, false),
          child: VmBusy(busy: _busy, child: Text(s.t('Cancel', 'റദ്ദാക്കുക'))),
        ),
        FilledButton(
          key: const ValueKey('pin-save'),
          onPressed: _busy ? null : _save,
          child: VmBusy(busy: _busy, child: Text(s.t('Save PIN', 'PIN സൂക്ഷിക്കുക'))),
        ),
      ],
    );
  }
}

/// From a child profile: the parent PIN returns the parent's own session.
Future<void> leaveChildProfile(BuildContext context, WidgetRef ref) async {
  final s = ref.read(appStringsProvider);
  ProfileTokens? tokens;
  final ok = await showDialog<bool>(
    context: context,
    barrierDismissible: false,
    builder: (_) => PinDialog(
      title: s.t('Parent PIN', 'പാരന്റ് PIN'),
      body: s.t(
        'Enter your PIN to go back to your own profile.',
        'നിങ്ങളുടെ പ്രൊഫൈലിലേക്ക് മടങ്ങാൻ PIN നൽകുക.',
      ),
      onSubmit: (pin) async {
        try {
          await sendWaitingAnswers(ref);
          tokens = await ref.read(managedApiProvider).leave(pin);
          return null;
        } catch (e) {
          return managedErrorText(s, e);
        }
      },
    ),
  );
  final t = tokens;
  if (ok == true && t != null && context.mounted) {
    await finishProfileSwitch(context, ref, t);
  }
}

/// Settings → Child profiles.
class ManagedChildrenScreen extends ConsumerStatefulWidget {
  const ManagedChildrenScreen({super.key});

  @override
  ConsumerState<ManagedChildrenScreen> createState() =>
      _ManagedChildrenScreenState();
}

class _ManagedChildrenScreenState extends ConsumerState<ManagedChildrenScreen> {
  bool _busy = false;

  Future<void> _add() async {
    final added = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => const _AddChildSheet(),
    );
    if (added == true) ref.invalidate(managedChildrenProvider);
  }

  Future<void> _open(ManagedChild child) async {
    if (_busy) return;
    final s = ref.read(appStringsProvider);
    var pin = ref.read(pinStatusProvider).valueOrNull;
    pin ??= await ref.read(managedApiProvider).pinStatus();
    if (!pin.isSet) {
      if (!mounted) return;
      final saved = await showSetPinDialog(context, ref, changing: false);
      if (!saved) return;
    }
    if (!mounted) return;
    final go = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(
          s.t(
            'Open ${child.name}\'s profile?',
            '${child.name}-ന്റെ പ്രൊഫൈൽ തുറക്കണോ?',
          ),
        ),
        content: Text(
          s.t(
            'You will need your PIN to come back to your own profile.',
            'നിങ്ങളുടെ പ്രൊഫൈലിലേക്ക് മടങ്ങാൻ PIN വേണം.',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(s.t('Cancel', 'റദ്ദാക്കുക')),
          ),
          FilledButton(
            key: const ValueKey('open-confirm'),
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(s.t('Open', 'തുറക്കുക')),
          ),
        ],
      ),
    );
    if (go != true || !mounted) return;
    setState(() => _busy = true);
    try {
      await sendWaitingAnswers(ref);
      final tokens = await ref.read(managedApiProvider).enter(child.id);
      if (!mounted) return;
      await finishProfileSwitch(context, ref, tokens);
    } catch (e) {
      if (!mounted) return;
      setState(() => _busy = false);
      VmToast.show(context, managedErrorText(s, e), type: VmToastType.error);
    }
  }

  Future<void> _remove(ManagedChild child) async {
    final s = ref.read(appStringsProvider);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(
          s.t(
            'Remove ${child.name}\'s profile?',
            '${child.name}-ന്റെ പ്രൊഫൈൽ നീക്കണോ?',
          ),
        ),
        content: Text(
          s.t(
            'Everything saved in this profile, such as progress and scores, is erased. This cannot be undone.',
            'ഈ പ്രൊഫൈലിൽ സൂക്ഷിച്ച പുരോഗതി, സ്കോറുകൾ എന്നിവയെല്ലാം ഇല്ലാതാകും. തിരിച്ചെടുക്കാനാവില്ല.',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(s.t('Cancel', 'റദ്ദാക്കുക')),
          ),
          FilledButton(
            key: const ValueKey('remove-confirm'),
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(s.t('Remove', 'നീക്കുക')),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(managedApiProvider).remove(child.id);
      ref.invalidate(managedChildrenProvider);
    } catch (e) {
      if (mounted) {
        VmToast.show(context, managedErrorText(s, e), type: VmToastType.error);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final children = ref.watch(managedChildrenProvider);
    final pin = ref.watch(pinStatusProvider).valueOrNull;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Child profiles', 'കുട്ടികളുടെ പ്രൊഫൈൽ'))),
      body: AsyncStateView(
        loading: children.isLoading && !children.hasValue,
        error: children.hasError
            ? s.t(
                'Could not load child profiles.',
                'കുട്ടികളുടെ പ്രൊഫൈൽ ലോഡ് ചെയ്യാനായില്ല.',
              )
            : null,
        onRetry: () => ref.invalidate(managedChildrenProvider),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              s.t(
                'For children aged $kMinChildAge to $kMaxChildAge. They use Sargow without an account of their own, and only you can open their profile. Older children sign up themselves and link to you.',
                '$kMinChildAge മുതൽ $kMaxChildAge വയസ്സ് വരെയുള്ള കുട്ടികൾക്ക്. സ്വന്തം അക്കൗണ്ട് ഇല്ലാതെ ഉപയോഗിക്കാം; നിങ്ങൾക്ക് മാത്രമേ പ്രൊഫൈൽ തുറക്കാനാകൂ. മുതിർന്ന കുട്ടികൾ സ്വയം സൈൻ അപ് ചെയ്ത് നിങ്ങളുമായി ലിങ്ക് ചെയ്യുന്നു.',
              ),
              style: TextStyle(color: VmColors.muted),
            ),
            const SizedBox(height: 16),
            VmCard(
              child: Row(
                children: [
                  Icon(CupertinoIcons.lock_fill, color: VmColors.brand),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          s.t('Parent PIN', 'പാരന്റ് PIN'),
                          style: Theme.of(context).textTheme.titleSmall,
                        ),
                        Text(
                          pin == null
                              ? '…'
                              : pin.isSet
                              ? s.t('Set', 'സജ്ജമാക്കി')
                              : s.t('Not set yet', 'ഇതുവരെ ഇല്ല'),
                          style: TextStyle(color: VmColors.muted),
                        ),
                      ],
                    ),
                  ),
                  OutlinedButton(
                    key: const ValueKey('set-pin'),
                    onPressed: pin == null
                        ? null
                        : () async {
                            await showSetPinDialog(
                              context,
                              ref,
                              changing: pin.isSet,
                            );
                          },
                    child: Text(
                      pin?.isSet == true
                          ? s.t('Change', 'മാറ്റുക')
                          : s.t('Set PIN', 'PIN ഇടുക'),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            for (final c in children.valueOrNull ?? const <ManagedChild>[])
              Padding(
                key: ValueKey('child-${c.id}'),
                padding: const EdgeInsets.only(bottom: 8),
                child: VmCard(
                  child: Row(
                    children: [
                      Icon(CupertinoIcons.smiley, color: VmColors.brand),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          c.name,
                          style: Theme.of(context).textTheme.titleSmall,
                        ),
                      ),
                      FilledButton(
                        key: ValueKey('open-${c.id}'),
                        onPressed: _busy ? null : () => _open(c),
                        child: VmBusy(busy: _busy, child: Text(s.t('Open', 'തുറക്കുക'))),
                      ),
                      IconButton(
                        key: ValueKey('remove-${c.id}'),
                        tooltip: s.t('Remove profile', 'പ്രൊഫൈൽ നീക്കുക'),
                        onPressed: _busy ? null : () => _remove(c),
                        icon: const Icon(CupertinoIcons.trash),
                      ),
                    ],
                  ),
                ),
              ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              key: const ValueKey('add-child'),
              onPressed: _busy ? null : _add,
              icon: const Icon(CupertinoIcons.add),
              label: VmBusy(busy: _busy, child: Text(s.t('Add a child', 'കുട്ടിയെ ചേർക്കുക'))),
            ),
          ],
        ),
      ),
    );
  }
}

class _AddChildSheet extends ConsumerStatefulWidget {
  const _AddChildSheet();

  @override
  ConsumerState<_AddChildSheet> createState() => _AddChildSheetState();
}

class _AddChildSheetState extends ConsumerState<_AddChildSheet> {
  final _name = TextEditingController();
  int? _year;
  bool _consented = false;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _name.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  bool get _ready =>
      _name.text.trim().isNotEmpty && _year != null && _consented && !_busy;

  Future<void> _create() async {
    final s = ref.read(appStringsProvider);
    if (!_ready) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await runAsAdult(
        context,
        () => ref
            .read(managedApiProvider)
            .create(
              name: _name.text.trim(),
              birthYear: _year!,
              consentVersion: familyConsentVersion,
            ),
      );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = _status(e) == 409
            ? s.t(
                'You can add up to 5 child profiles.',
                'പരമാവധി 5 കുട്ടികളുടെ പ്രൊഫൈൽ ചേർക്കാം.',
              )
            : managedErrorText(s, e);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        20,
        20,
        20 + MediaQuery.of(context).viewInsets.bottom,
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              s.t('Add a child', 'കുട്ടിയെ ചേർക്കുക'),
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 12),
            TextField(
              key: const ValueKey('child-name'),
              controller: _name,
              enabled: !_busy,
              maxLength: 30,
              textCapitalization: TextCapitalization.words,
              decoration: InputDecoration(
                labelText: s.t('First name', 'ആദ്യ പേര്'),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
            ),
            const SizedBox(height: 8),
            DropdownButtonFormField<int>(
              key: const ValueKey('child-year'),
              initialValue: _year,
              onChanged: _busy ? null : (v) => setState(() => _year = v),
              decoration: InputDecoration(
                labelText: s.t('Year of birth', 'ജനിച്ച വർഷം'),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              items: [
                for (final y in childBirthYears())
                  DropdownMenuItem(value: y, child: Text('$y')),
              ],
            ),
            const SizedBox(height: 12),
            ConsentBlock(
              checkboxKey: const ValueKey('child-consent'),
              checked: _consented,
              onChanged: _busy ? null : (v) => setState(() => _consented = v),
            ),
            if (_error != null) ...[
              const SizedBox(height: 8),
              Text(_error!, style: TextStyle(color: VmColors.danger)),
            ],
            const SizedBox(height: 12),
            FilledButton(
              key: const ValueKey('child-create'),
              onPressed: _ready ? _create : null,
              child: Text(s.t('Create profile', 'പ്രൊഫൈൽ ഉണ്ടാക്കുക')),
            ),
          ],
        ),
      ),
    );
  }
}
