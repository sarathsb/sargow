import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';
import 'package:share_plus/share_plus.dart';
import '../../family/application/roles_provider.dart';
import '../../family/data/family_api.dart';
import '../../family/presentation/birth_year_sheet.dart' show parseBirthYear;
import '../../family/presentation/role_widgets.dart';

import '../../../core/ui/loading.dart';
class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  final _name = TextEditingController();
  final _birthYear = TextEditingController();
  String? _inviteCode;
  bool _inviting = false;
  AppRole _role = AppRole.student;
  String _exam = 'PSC';
  String _level = 'Beginner';
  int _dailyMinutes = 45;
  late bool _malayalam = ref.read(localeControllerProvider);
  bool _loading = false;
  String? _error;

  int? get _year => parseBirthYear(_birthYear.text.trim());

  /// Under 18 and a student: a parent must be invited before continuing (DPDP).
  bool get _needsParent {
    final y = _year;
    return _role == AppRole.student &&
        y != null &&
        DateTime.now().year - y < 18;
  }

  Future<void> _invite() async {
    final s = ref.read(appStringsProvider);
    setState(() => _inviting = true);
    try {
      // The birth year is saved first so the link can apply the minor rules.
      await ref.read(familyApiProvider).setBirthYear(_year!);
      final invite = await ref.read(familyApiProvider).createInvite();
      if (!mounted) return;
      setState(() => _inviteCode = invite.code);
      await SharePlus.instance.share(ShareParams(text: s.t(
        'Join me on Sargow as my parent. Open the app, go to Family and enter this code: ${invite.code}',
        'സർഗോയിൽ എൻ്റെ രക്ഷിതാവായി ചേരൂ. ആപ്പിൽ Family തുറന്ന് ഈ കോഡ് നൽകൂ: ${invite.code}',
      )));
    } catch (_) {
      if (mounted) {
        setState(() => _error = s.t('Could not create the parent invite. Try again.',
            'രക്ഷിതാവിനുള്ള ക്ഷണം ഉണ്ടാക്കാനായില്ല. വീണ്ടും ശ്രമിക്കൂ.'));
      }
    } finally {
      if (mounted) setState(() => _inviting = false);
    }
  }

  Future<void> _finish() async {
    if (_role == AppRole.student && _needsParent && _inviteCode == null) {
      setState(() => _error = ref.read(appStringsProvider).t(
          'Invite a parent or guardian to continue.',
          'തുടരാൻ ഒരു രക്ഷിതാവിനെ ക്ഷണിക്കൂ.'));
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    final session = ref.read(sessionProvider);
    try {
      if (!session.isDemo) {
        final api = ref.read(apiClientProvider);
        if (_name.text.trim().isNotEmpty) {
          await api.patch('/users/me', data: {
            'displayName': _name.text.trim(),
            'locale': _malayalam ? 'ml' : 'en',
          });
        }
        await api.patch('/users/me/preferences', data: {
          'preparationLevel': _level,
          'dailyStudyTargetMin': _dailyMinutes,
          'preferMalayalam': _malayalam,
          'studyGoals': {'primaryExamLabel': _exam},
          'onboardingCompleted': true,
        });
      }
      await ref.read(activeRoleProvider.notifier).set(_effectiveRole);
      await ref.read(sessionProvider.notifier).markOnboardingDoneLocally();
      ref.read(onboardingNeededProvider.notifier).state = false;
      if (mounted) context.go('/home');
    } catch (e) {
      setState(() => _error = 'Could not save preferences. Try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  /// A teacher choice only counts once a centre has added the user; until
  /// then they continue as a student.
  bool get _teacherWithoutCentre =>
      _role == AppRole.teacher &&
      (ref.read(rolesProvider).valueOrNull?.teacherIn.isEmpty ?? true);

  AppRole get _effectiveRole =>
      _teacherWithoutCentre ? AppRole.student : _role;

  @override
  void dispose() {
    _name.dispose();
    _birthYear.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: const Text('Get started')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        children: [
          VmReveal(
            child: VmCard(
              gradient: VmColors.heroGradient,
              borderColor: null,
              radius: 18,
              shadow: VmShadows.glow,
              padding: const EdgeInsets.all(22),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'What should you study?',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 24,
                      fontWeight: FontWeight.w600,
                      letterSpacing: -0.4,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'We’ll personalize your home feed. You can change this later in Settings.',
                    style: TextStyle(
                      color: Colors.white.withValues(alpha: 0.82),
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          VmReveal(
            index: 1,
            child: VmCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    s.onboardingRoleTitle,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final role in AppRole.values)
                        ChoiceChip(
                          key: Key('onboarding-role-${role.name}'),
                          label: Text(roleLabel(s, role)),
                          selected: _role == role,
                          onSelected: (_) {
                            vmHaptic(VmHaptic.selection);
                            setState(() => _role = role);
                          },
                          
                        ),
                    ],
                  ),
                  if (_teacherWithoutCentre) ...[
                    const SizedBox(height: 8),
                    Text(
                      s.teacherNeedsCentreNotice,
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                  ],
                  const SizedBox(height: 16),
                  TextField(
                    controller: _name,
                    decoration: const InputDecoration(labelText: 'Your name'),
                  ),
                ],
              ),
            ),
          ),
          if (_role == AppRole.student) ...[
            const SizedBox(height: 14),
            VmCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(s.t('Parent or guardian', 'രക്ഷിതാവ്'),
                      style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 12),
                  TextField(
                    key: const Key('onboarding-birth-year'),
                    controller: _birthYear,
                    keyboardType: TextInputType.number,
                    maxLength: 4,
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      labelText: s.t('Your birth year', 'ജനന വർഷം'),
                      counterText: '',
                    ),
                  ),
                  if (_needsParent) ...[
                    const SizedBox(height: 8),
                    Text(s.t(
                      'You are under 18, so a parent or guardian must be invited. Share the code with them.',
                      '18 വയസ്സിന് താഴെയായതിനാൽ ഒരു രക്ഷിതാവിനെ ക്ഷണിക്കണം. കോഡ് അവർക്ക് അയയ്ക്കൂ.',
                    )),
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      key: const Key('onboarding-invite-parent'),
                      icon: Icon(_inviteCode == null ? Icons.person_add_alt : Icons.check),
                      onPressed: _inviting ? null : _invite,
                      label: Text(_inviteCode == null
                          ? s.t('Invite parent', 'രക്ഷിതാവിനെ ക്ഷണിക്കുക')
                          : s.t('Invited: $_inviteCode (share again)',
                              'ക്ഷണിച്ചു: $_inviteCode (വീണ്ടും അയയ്ക്കുക)')),
                    ),
                  ],
                ],
              ),
            ),
          ],
          const SizedBox(height: 14),
          VmReveal(
            index: 2,
            child: VmCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Exam focus',
                      style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: ['PSC', 'SSC', 'Banking', 'Placement']
                        .map(
                          (e) => ChoiceChip(
                            label: Text(e),
                            selected: _exam == e,
                            onSelected: (_) {
                              vmHaptic(VmHaptic.selection);
                              setState(() => _exam = e);
                            },
                            
                          ),
                        )
                        .toList(),
                  ),
                  const SizedBox(height: 18),
                  Text('Preparation level',
                      style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: ['Beginner', 'Intermediate', 'Advanced']
                        .map(
                          (e) => ChoiceChip(
                            label: Text(e),
                            selected: _level == e,
                            onSelected: (_) {
                              vmHaptic(VmHaptic.selection);
                              setState(() => _level = e);
                            },
                            
                          ),
                        )
                        .toList(),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          VmReveal(
            index: 3,
            child: VmCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Daily study target: $_dailyMinutes min',
                      style: Theme.of(context).textTheme.titleMedium),
                  Slider(
                    value: _dailyMinutes.toDouble(),
                    min: 15,
                    max: 180,
                    divisions: 11,
                    activeColor: VmColors.brand,
                    onChanged: (v) => setState(() => _dailyMinutes = v.round()),
                  ),
                  SwitchListTile(
                    value: _malayalam,
                    onChanged: (v) {
                      setState(() => _malayalam = v);
                      ref.read(localeControllerProvider.notifier).setMalayalam(v);
                    },
                    title: const Text('Prefer Malayalam where available'),
                    activeThumbColor: VmColors.brand,
                    contentPadding: EdgeInsets.zero,
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          if (_error != null) ...[
            Text(_error!, style: TextStyle(color: VmColors.danger)),
            const SizedBox(height: 8),
          ],
          VmReveal(
            index: 4,
            child: FilledButton(
              onPressed: _loading ? null : _finish,
              child: VmBusy(busy: _loading, child: Text(_loading ? 'Saving…' : 'Start learning')),
            ),
          ),
          const SizedBox(height: 12),
          const Center(child: VmChip('You can update preferences anytime')),
        ],
      ),
    );
  }
}
