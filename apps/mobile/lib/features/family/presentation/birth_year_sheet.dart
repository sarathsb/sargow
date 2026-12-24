import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../application/roles_provider.dart';
import '../data/family_api.dart';

import '../../../core/ui/loading.dart';
const kMinBirthYear = 1950;

/// The year typed in the sheet, or null when it is not a year from
/// [kMinBirthYear] up to this year.
int? parseBirthYear(String text, {DateTime? now}) {
  final year = int.tryParse(text.trim());
  if (year == null) return null;
  final max = (now ?? DateTime.now()).year;
  return year >= kMinBirthYear && year <= max ? year : null;
}

/// Offers the birth-year sheet once per session when the API says it is
/// missing. Never shown in demo mode.
class BirthYearGate extends ConsumerStatefulWidget {
  const BirthYearGate({super.key, required this.child});
  final Widget child;

  @override
  ConsumerState<BirthYearGate> createState() => _BirthYearGateState();
}

class _BirthYearGateState extends ConsumerState<BirthYearGate> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback(
      (_) => _maybeShow(ref.read(rolesProvider).valueOrNull),
    );
  }

  void _maybeShow(MyRoles? roles) {
    if (!mounted || roles == null || !roles.needsBirthYear) return;
    if (ref.read(sessionProvider).isDemo) return;
    if (ref.read(birthYearPromptedProvider)) return;
    ref.read(birthYearPromptedProvider.notifier).state = true;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      isDismissible: false,
      enableDrag: false,
      builder: (_) => const BirthYearSheet(),
    );
  }

  @override
  Widget build(BuildContext context) {
    ref.listen<AsyncValue<MyRoles>>(
      rolesProvider,
      (_, next) => _maybeShow(next.valueOrNull),
    );
    return widget.child;
  }
}

/// Runs [action]. When the server answers PARENT_MUST_BE_ADULT, shows the
/// birth-year sheet and, only if a year was saved, runs [action] exactly once
/// more. Any other error, a cancelled sheet or a second failure is rethrown
/// for the caller to explain.
Future<void> runAsAdult(
  BuildContext context,
  Future<void> Function() action,
) async {
  try {
    await action();
  } catch (e) {
    if (familyFailureFrom(e) != FamilyFailure.parentMustBeAdult ||
        !context.mounted) {
      rethrow;
    }
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      isDismissible: false,
      enableDrag: false,
      builder: (_) => const BirthYearSheet(cancellable: true),
    );
    if (saved != true) rethrow;
    await action();
  }
}

class BirthYearSheet extends ConsumerStatefulWidget {
  const BirthYearSheet({super.key, this.cancellable = false});

  /// Shows a Cancel button (used when a join or confirm asked for the year;
  /// the once-per-session prompt stays non-dismissible).
  final bool cancellable;

  @override
  ConsumerState<BirthYearSheet> createState() => _BirthYearSheetState();
}

class _BirthYearSheetState extends ConsumerState<BirthYearSheet> {
  final _controller = TextEditingController();
  String? _error;
  bool _saving = false;
  bool _locked = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_saving) return;
    final s = ref.read(appStringsProvider);
    final year = parseBirthYear(_controller.text);
    if (year == null) {
      setState(() => _error = s.birthYearInvalid(kMinBirthYear, DateTime.now().year));
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref.read(familyApiProvider).setBirthYear(year);
      ref.invalidate(rolesProvider);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      final failure = familyFailureFrom(e);
      if (failure == FamilyFailure.birthYearLocked) ref.invalidate(rolesProvider);
      setState(() {
        _saving = false;
        _locked = failure == FamilyFailure.birthYearLocked;
        _error = s.familyFailure(failure);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return PopScope(
      canPop: false,
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          20,
          20,
          20 + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(s.birthYearTitle, style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 12),
            TextField(
              key: const Key('birth-year-field'),
              controller: _controller,
              enabled: !_locked,
              keyboardType: TextInputType.number,
              inputFormatters: [
                FilteringTextInputFormatter.digitsOnly,
                LengthLimitingTextInputFormatter(4),
              ],
              decoration: InputDecoration(labelText: s.birthYearLabel),
              onSubmitted: (_) => _save(),
            ),
            if (_error != null) ...[
              const SizedBox(height: 8),
              Text(_error!, style: TextStyle(color: VmColors.danger)),
            ],
            const SizedBox(height: 10),
            Text(
              s.birthYearWhy,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: VmColors.muted,
              ),
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                key: const Key('birth-year-save'),
                onPressed: _saving
                    ? null
                    : _locked
                    ? () => Navigator.of(context).pop()
                    : _save,
                child: VmBusy(busy: _saving, child: Text(_locked ? s.ok : s.birthYearSave)),
              ),
            ),
            if (widget.cancellable && !_locked)
              SizedBox(
                width: double.infinity,
                child: TextButton(
                  key: const Key('birth-year-cancel'),
                  onPressed: _saving
                      ? null
                      : () => Navigator.of(context).pop(false),
                  child: VmBusy(busy: _saving, child: Text(s.cancel)),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
