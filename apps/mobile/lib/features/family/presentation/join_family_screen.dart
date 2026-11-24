import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../application/roles_provider.dart';
import '../data/family_api.dart';
import 'birth_year_sheet.dart';
import 'consent_block.dart';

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

  @override
  void initState() {
    super.initState();
    // The invite is now open, so it no longer needs resuming after login.
    Future.microtask(() {
      if (mounted) ref.read(pendingJoinCodeProvider.notifier).state = null;
    });
  }

  String get _code => widget.code.trim().toUpperCase();

  Future<void> _accept() async {
    if (_busy) return;
    final s = ref.read(appStringsProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    final api = ref.read(familyApiProvider);
    try {
      // An under-age or unknown-age caller is asked for a birth year, then
      // the same accept (same consent version) is retried once.
      await runAsAdult(
        context,
        () => api.acceptInvite(_code, familyConsentVersion),
      );
      ref.invalidate(rolesProvider);
      await ref.read(activeRoleProvider.notifier).set(AppRole.parent);
      if (mounted) context.go('/parent');
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = s.familyFailure(familyFailureFrom(e, call: FamilyCall.accept));
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    // A link opened from a cold start waits for the session before calling the API.
    final status = ref.watch(sessionProvider.select((x) => x.status));
    final signedIn = status == AppSessionStatus.authenticated;
    final preview = signedIn ? ref.watch(invitePreviewProvider(_code)) : null;
    // Demo and signed-out sessions can never join, so say so instead of
    // checking forever.
    final mustSignIn =
        status == AppSessionStatus.demo ||
        status == AppSessionStatus.unauthenticated;
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: Text(s.joinTitle),
        leading: BackButton(
          onPressed: () =>
              context.canPop() ? context.pop() : context.go('/home'),
        ),
      ),
      body: preview == null
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  mustSignIn ? s.joinSignInFirst : s.joinChecking,
                  textAlign: TextAlign.center,
                ),
              ),
            )
          : preview.when(
              loading: () => Center(child: Text(s.joinChecking)),
              error: (e, _) {
                final failure = familyFailureFrom(e);
                return Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          s.familyFailure(failure),
                          textAlign: TextAlign.center,
                        ),
                        if (failure == FamilyFailure.other) ...[
                          const SizedBox(height: 16),
                          FilledButton(
                            onPressed: () =>
                                ref.invalidate(invitePreviewProvider(_code)),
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
                  ConsentBlock(
                    checkboxKey: const Key('join-consent'),
                    checked: _consented,
                    onChanged: _busy
                        ? null
                        : (v) => setState(() => _consented = v),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      _error!,
                      style: const TextStyle(color: VmColors.danger),
                    ),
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
