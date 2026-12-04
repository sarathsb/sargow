import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/ui/vm_widgets.dart';
import '../application/roles_provider.dart';
import '../data/family_api.dart';
import 'birth_year_sheet.dart';
import 'consent_block.dart';

class FamilyOverview {
  const FamilyOverview({
    required this.myUserId,
    required this.invites,
    required this.links,
  });

  final String myUserId;
  final List<FamilyInvite> invites;
  final List<FamilyLink> links;

  /// Parents linked to me as a learner.
  List<FamilyLink> get parents =>
      links.where((l) => l.studentUserId == myUserId).toList();

  /// Children linked to me as a parent.
  List<FamilyLink> get children =>
      links.where((l) => l.parentUserId == myUserId).toList();
}

final familyOverviewProvider = FutureProvider.autoDispose<FamilyOverview>((
  ref,
) async {
  final api = ref.watch(familyApiProvider);
  final results = await Future.wait([
    api.myUserId(),
    api.listInvites(),
    api.listLinks(),
  ]);
  return FamilyOverview(
    myUserId: results[0] as String,
    invites: results[1] as List<FamilyInvite>,
    links: results[2] as List<FamilyLink>,
  );
});

/// Me → Family: invite a parent, see who is linked, or join as a parent.
class FamilyScreen extends ConsumerStatefulWidget {
  const FamilyScreen({super.key});

  @override
  ConsumerState<FamilyScreen> createState() => _FamilyScreenState();
}

class _FamilyScreenState extends ConsumerState<FamilyScreen> {
  final _code = TextEditingController();
  FamilyInvite? _created;
  bool _creating = false;
  String? _error;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _create() async {
    final s = ref.read(appStringsProvider);
    setState(() {
      _creating = true;
      _error = null;
    });
    try {
      final invite = await ref.read(familyApiProvider).createInvite();
      ref.invalidate(familyOverviewProvider);
      if (mounted) setState(() => _created = invite);
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = s.familyFailure(
            familyFailureFrom(e, call: FamilyCall.createInvite),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _creating = false);
    }
  }

  Future<void> _share(FamilyInvite invite) {
    final s = ref.read(appStringsProvider);
    return SharePlus.instance.share(
      ShareParams(text: s.inviteShareMessage(invite.shareUrl)),
    );
  }

  Future<void> _deleteInvite(FamilyInvite invite) async {
    await _run(() => ref.read(familyApiProvider).deleteInvite(invite.id));
    if (_created?.id == invite.id && mounted) setState(() => _created = null);
  }

  Future<void> _revoke(FamilyLink link) async {
    final s = ref.read(appStringsProvider);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(s.revokeTitle),
        content: Text(s.revokeBody),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(s.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(s.revoke),
          ),
        ],
      ),
    );
    if (ok != true) return;
    await _run(() => ref.read(familyApiProvider).revokeLink(link.id));
    ref.invalidate(rolesProvider);
  }

  Future<void> _run(Future<void> Function() action) async {
    final s = ref.read(appStringsProvider);
    try {
      await action();
      ref.invalidate(familyOverviewProvider);
    } catch (e) {
      if (mounted) {
        setState(() => _error = s.familyFailure(familyFailureFrom(e)));
      }
    }
  }

  void _openCode() {
    final code = normalizeInviteCode(_code.text);
    if (code == null) {
      final s = ref.read(appStringsProvider);
      setState(() => _error = s.familyFailure(FamilyFailure.notFound));
      return;
    }
    setState(() => _error = null);
    context.push('/join/$code');
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    if (ref.watch(sessionProvider).isDemo) {
      return Scaffold(
        appBar: AppBar(title: Text(s.familyTitle)),
        body: Center(
          child: VmComingSoon(
            icon: CupertinoIcons.lock,
            title: s.t('Sign in to use this', 'ഇത് ഉപയോഗിക്കാൻ സൈൻ ഇൻ ചെയ്യുക'),
            message: s.t(
              'It needs your account, so demo mode leaves it out.',
              'ഇതിന് അക്കൗണ്ട് വേണം, അതിനാൽ ഡെമോയിൽ ഇല്ല.',
            ),
          ),
        ),
      );
    }

    final overview = ref.watch(familyOverviewProvider);
    final roles = ref.watch(rolesProvider).valueOrNull;
    final pending = roles?.pendingConfirmations ?? const [];

    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: Text(s.familyTitle)),
      body: AsyncStateView(
        loading: overview.isLoading && !overview.hasValue,
        error: overview.hasError && !overview.hasValue
            ? s.familyLoadError
            : null,
        onRetry: () => ref.invalidate(familyOverviewProvider),
        child: RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(rolesProvider);
            ref.invalidate(familyOverviewProvider);
            await ref.read(familyOverviewProvider.future);
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(20),
            children: [
              if (pending.isNotEmpty) ...[
                PendingConfirmationsCard(pending: pending),
                const SizedBox(height: 16),
              ],
              _Heading(s.shareWithParent),
              Text(s.shareWithParentHint),
              const SizedBox(height: 12),
              if (_created != null)
                _InviteCode(invite: _created!, onShare: _share),
              FilledButton.icon(
                key: const Key('family-create-invite'),
                onPressed: _creating ? null : _create,
                icon: const Icon(CupertinoIcons.link),
                label: Text(s.createInvite),
              ),
              if (_error != null) ...[
                const SizedBox(height: 8),
                Text(_error!, style: TextStyle(color: VmColors.danger)),
              ],
              const SizedBox(height: 20),
              _Heading(s.openInvites),
              if (overview.valueOrNull?.invites.isEmpty ?? true)
                Text(
                  s.noOpenInvites,
                  style: TextStyle(color: VmColors.muted),
                )
              else
                for (final invite in overview.value!.invites)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(
                      invite.code,
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        letterSpacing: 2,
                      ),
                    ),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          tooltip: s.shareInvite,
                          icon: const Icon(CupertinoIcons.share),
                          onPressed: () => _share(invite),
                        ),
                        IconButton(
                          tooltip: s.deleteInvite,
                          icon: const Icon(CupertinoIcons.trash),
                          onPressed: () => _deleteInvite(invite),
                        ),
                      ],
                    ),
                  ),
              const SizedBox(height: 20),
              _Heading(s.linkedParents),
              if (overview.valueOrNull?.parents.isEmpty ?? true)
                Text(
                  s.noLinkedParents,
                  style: TextStyle(color: VmColors.muted),
                )
              else
                for (final link in overview.value!.parents)
                  _LinkTile(
                    name: link.parentName,
                    actionLabel: s.revoke,
                    onAction: () => _revoke(link),
                  ),
              if (overview.valueOrNull?.children.isNotEmpty ?? false) ...[
                const SizedBox(height: 20),
                _Heading(s.linkedChildren),
                for (final link in overview.value!.children.where(
                  (l) => !l.isPending,
                ))
                  _LinkTile(
                    name: link.studentName,
                    actionLabel: s.revoke,
                    onAction: () => _revoke(link),
                  ),
              ],
              const SizedBox(height: 20),
              _Heading(s.haveACode),
              Text(s.enterCodeHint),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      key: const Key('family-code-field'),
                      controller: _code,
                      maxLength: kInviteCodeLength,
                      textCapitalization: TextCapitalization.characters,
                      inputFormatters: [UpperCaseTextFormatter()],
                      decoration: InputDecoration(
                        labelText: s.codeLabel,
                        counterText: '',
                      ),
                      onSubmitted: (_) => _openCode(),
                    ),
                  ),
                  const SizedBox(width: 12),
                  FilledButton(
                    onPressed: _openCode,
                    child: Text(s.continueLabel),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class UpperCaseTextFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue old,
    TextEditingValue next,
  ) => next.copyWith(text: next.text.toUpperCase());
}

class _Heading extends StatelessWidget {
  const _Heading(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 6),
    child: Text(text, style: Theme.of(context).textTheme.titleMedium),
  );
}

class _InviteCode extends ConsumerWidget {
  const _InviteCode({required this.invite, required this.onShare});
  final FamilyInvite invite;
  final Future<void> Function(FamilyInvite) onShare;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: VmCard(
        child: Column(
          children: [
            SelectableText(
              invite.code,
              key: const Key('family-invite-code'),
              style: TextStyle(
                fontSize: 32,
                fontWeight: FontWeight.w600,
                letterSpacing: 6,
                color: VmColors.ink,
              ),
            ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () => onShare(invite),
              icon: const Icon(CupertinoIcons.share),
              label: Text(s.shareInvite),
            ),
          ],
        ),
      ),
    );
  }
}

class _LinkTile extends StatelessWidget {
  const _LinkTile({
    required this.name,
    required this.actionLabel,
    required this.onAction,
  });
  final String name;
  final String actionLabel;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) => ListTile(
    contentPadding: EdgeInsets.zero,
    leading: Icon(CupertinoIcons.person_2_fill, color: VmColors.brand),
    title: Text(name),
    trailing: TextButton(onPressed: onAction, child: Text(actionLabel)),
  );
}

/// Links a centre created for this user that still need their confirmation.
/// Reused on the parent home (Task 13).
class PendingConfirmationsCard extends ConsumerStatefulWidget {
  const PendingConfirmationsCard({super.key, required this.pending});
  final List<PendingConfirmation> pending;

  @override
  ConsumerState<PendingConfirmationsCard> createState() =>
      _PendingConfirmationsCardState();
}

class _PendingConfirmationsCardState
    extends ConsumerState<PendingConfirmationsCard> {
  String? _busyId;
  bool _consented = false;
  String? _error;

  Future<void> _confirm(PendingConfirmation p) async {
    if (_busyId != null) return;
    final s = ref.read(appStringsProvider);
    setState(() {
      _busyId = p.linkId;
      _error = null;
    });
    final api = ref.read(familyApiProvider);
    try {
      await runAsAdult(
        context,
        () => api.confirmLink(p.linkId, familyConsentVersion),
      );
      ref.invalidate(rolesProvider);
      ref.invalidate(familyOverviewProvider);
      // Consent is given per child: the next confirm needs a fresh tick.
      if (mounted) setState(() => _consented = false);
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = s.familyFailure(
            familyFailureFrom(e, call: FamilyCall.confirm),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.pending.isEmpty) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    return VmCard(
      color: VmColors.accentSoft,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            s.pendingConfirmationsTitle,
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 4),
          ConsentBlock(
            checkboxKey: const Key('consent-checkbox'),
            checked: _consented,
            onChanged: _busyId == null
                ? (v) => setState(() => _consented = v)
                : null,
          ),
          for (final p in widget.pending)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(s.pendingConfirmationFor(p.studentDisplayName)),
              trailing: FilledButton(
                key: Key('confirm-${p.linkId}'),
                onPressed: _consented && _busyId == null
                    ? () => _confirm(p)
                    : null,
                child: Text(s.confirmLink),
              ),
            ),
          if (_error != null)
            Text(_error!, style: TextStyle(color: VmColors.danger)),
        ],
      ),
    );
  }
}
