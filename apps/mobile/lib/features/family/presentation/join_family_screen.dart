import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../application/roles_provider.dart';
import '../data/family_api.dart';

final invitePreviewProvider = FutureProvider.autoDispose
    .family<InvitePreview, String>((ref, code) {
      return ref.watch(familyApiProvider).previewInvite(code);
    });

/// A parent opens an invite (deep link or typed code), sees which child
/// invited them, consents, and becomes that child's linked parent.
class JoinFamilyScreen extends ConsumerStatefulWidget {
  const JoinFamilyScreen({super.key, required this.code});
  final String code;

  @override
  ConsumerState<JoinFamilyScreen> createState() => _JoinFamilyScreenState();
}

class _JoinFamilyScreenState extends ConsumerState<JoinFamilyScreen> {
  bool _consented = false;
  bool _busy = false;
  String? _error;

  String get _code => widget.code.trim().toUpperCase();

  Future<void> _accept() async {
    final s = ref.read(appStringsProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(familyApiProvider).acceptInvite(_code, familyConsentVersion);
      ref.invalidate(rolesProvider);
      await ref.read(activeRoleProvider.notifier).set(AppRole.parent);
      if (mounted) context.go('/parent');
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = s.familyFailure(familyFailureFrom(e));
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final preview = ref.watch(invitePreviewProvider(_code));
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: Text(s.joinTitle),
        leading: BackButton(
          onPressed: () => context.canPop() ? context.pop() : context.go('/home'),
        ),
      ),
      body: preview.when(
        loading: () => Center(child: Text(s.joinChecking)),
        error: (e, _) {
          final failure = familyFailureFrom(e);
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(s.familyFailure(failure), textAlign: TextAlign.center),
                  if (failure == FamilyFailure.other) ...[
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: () => ref.invalidate(invitePreviewProvider(_code)),
                      child: Text(s.retry),
                    ),
                  ],
                ],
              ),
            ),
          );
        },
        data: (p) => ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text(
              s.joinSummary(p.childDisplayName, p.className),
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 16),
            Text(s.familyConsentBody),
            const SizedBox(height: 8),
            CheckboxListTile(
              key: const Key('join-consent'),
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              value: _consented,
              onChanged: _busy ? null : (v) => setState(() => _consented = v ?? false),
              title: Text(s.familyConsentCheckbox),
            ),
            if (_error != null) ...[
              const SizedBox(height: 8),
              Text(_error!, style: const TextStyle(color: VmColors.danger)),
            ],
            const SizedBox(height: 16),
            FilledButton(
              key: const Key('join-accept'),
              onPressed: _consented && !_busy ? _accept : null,
              child: Text(s.joinAccept),
            ),
          ],
        ),
      ),
    );
  }
}
