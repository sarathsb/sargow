import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../account_deletion/data/account_deletion_api.dart';
import '../../account_deletion/presentation/pending_deletion_dialog.dart';
import '../../family/application/roles_provider.dart';
import 'google_button.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/config/app_config.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/ui/brand_mark.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/motion.dart';

import '../../../core/ui/loading.dart';
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  String? _error;
  bool _loading = false;

  Future<void> _login() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await _signIn('/auth/login', {
        'email': _email.text.trim(),
        'password': _password.text,
      });
    } catch (e) {
      setState(() {
        _error =
            AppConfig.allowDemoMode
                ? 'Login failed. Check API credentials, or continue in Demo mode.'
                : 'Login failed. Check your email and password.';
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  /// Gets tokens from [path], then opens home or onboarding.
  Future<void> _signIn(String path, Map<String, dynamic> body) async {
    final api = ref.read(apiClientProvider);
    // Temporarily clear demo flag so login can hit the network.
    final storage = ref.read(secureStorageProvider);
    await storage.delete(key: kPresentationModeKey);

    final res = await api.post(path, data: body);
    final data = Map<String, dynamic>.from(res['data'] as Map);
    // Asked here, before the session starts, so the answer needs no new screen.
    final pending = DateTime.tryParse('${data['deletionPendingAt']}');
    if (pending != null) {
      if (!mounted) return;
      final deletion = ref.read(accountDeletionApiProvider);
      final keep = await askToKeepAccount(context, ref.read(appStringsProvider), pending);
      if (!keep) return;
      await deletion.cancel(data['accessToken'] as String);
      if (!mounted) return;
    }
    // Signing in rebuilds the router and unmounts this screen, so keep what
    // is needed afterwards instead of reading `ref` again.
    final needsOnboarding = ref.read(onboardingNeededProvider.notifier);
    final session = ref.read(sessionProvider.notifier);
    await ref.read(sessionProvider.notifier).setAuthenticated(
          accessToken: data['accessToken'] as String,
          refreshToken: data['refreshToken'] as String,
        );
    final me = await api.get('/users/me');
    final pref = (me['data'] as Map?)?['preference'] as Map?;
    final onboarded = pref?['onboardingCompleted'] == true ||
        await session.isOnboardingDoneLocally();
    needsOnboarding.state = !onboarded;
    if (mounted) context.go(onboarded ? '/home' : '/onboarding');
  }

  Future<void> _demo() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    await ref.read(sessionProvider.notifier).enterDemoMode();
    await ref.read(sessionProvider.notifier).markOnboardingDoneLocally();
    if (mounted) {
      setState(() => _loading = false);
      context.go('/home');
    }
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Stack(
        children: [
          Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [
                    VmColors.navy,
                    VmColors.royal,
                    VmColors.purple,
                  ],
                ),
              ),
            ),
          ),
          SafeArea(
            // Scrolls on short screens; the card still sits at the bottom on tall ones.
            child: LayoutBuilder(
              builder: (context, c) => SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(24, 28, 24, 24),
              child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: c.maxHeight - 52),
              child: IntrinsicHeight(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const VmReveal(child: BrandMark(size: 64, onDark: true)),
                  const SizedBox(height: 12),
                  VmReveal(
                    index: 1,
                    child: Text(
                      AppStrings.appName,
                      style:
                          Theme.of(context).textTheme.displayMedium?.copyWith(
                                color: Colors.white,
                                fontSize: 44,
                                fontWeight: FontWeight.w600,
                                letterSpacing: -1.2,
                                height: 1,
                              ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  VmReveal(
                    index: 2,
                    child: Text(
                      ref.watch(appStringsProvider).tagline,
                      style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                            color: Colors.white.withValues(alpha: 0.82),
                          ),
                    ),
                  ),
                  const SizedBox(height: 4),
                  TextButton(
                    onPressed: _loading ? null : () => context.go('/register'),
                    style: TextButton.styleFrom(
                      foregroundColor: Colors.white,
                      padding: EdgeInsets.zero,
                      minimumSize: const Size(0, 32),
                      alignment: Alignment.centerLeft,
                      textStyle: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        decoration: TextDecoration.underline,
                        decorationColor: Colors.white,
                        decorationThickness: 2,
                      ),
                    ),
                    child: VmBusy(busy: _loading, child: Text(
                      ref.watch(appStringsProvider).t(
                            'New here? Create an account',
                            'പുതിയതാണോ? അക്കൗണ്ട് ഉണ്ടാക്കുക',
                          ),
                    )),
                  ),
                  const Spacer(),
                  VmReveal(
                    index: 4,
                    dy: 28,
                    child: Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(22),
                    decoration: BoxDecoration(
                      // Follows light/dark: the text and inputs inside are themed.
                      color: VmColors.card,
                      borderRadius: BorderRadius.circular(18),
                      boxShadow: VmShadows.lifted,
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Sign in to Sargow',
                          style: Theme.of(context).textTheme.headlineSmall,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          AppConfig.allowDemoMode
                              ? 'Sign in for live data, or open an explicit demo workspace.'
                              : 'Sign in to continue learning.',
                          style: Theme.of(context).textTheme.bodyMedium,
                        ),
                        const SizedBox(height: 18),
                        TextField(
                          controller: _email,
                          keyboardType: TextInputType.emailAddress,
                          decoration: const InputDecoration(labelText: 'Email'),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _password,
                          obscureText: true,
                          decoration:
                              const InputDecoration(labelText: 'Password'),
                        ),
                        Align(
                          alignment: Alignment.centerRight,
                          child: TextButton(
                            onPressed: _loading
                                ? null
                                : () => context.go('/forgot-password'),
                            child: VmBusy(busy: _loading, child: Text(ref.watch(appStringsProvider).t(
                                  'Forgot password?',
                                  'പാസ്‌വേഡ് മറന്നോ?',
                                ))),
                          ),
                        ),
                        SizedBox(
                          width: double.infinity,
                          child: FilledButton(
                            onPressed: _loading ? null : _login,
                            child: VmBusy(busy: _loading, child: Text(_loading ? 'Signing in…' : 'Sign in')),
                          ),
                        ),
                        GoogleButton(
                          enabled: !_loading,
                          onToken: (token) => _signIn('/auth/google', {'idToken': token}),
                        ),
                        const SizedBox(height: 10),
                        SizedBox(
                          width: double.infinity,
                          child: OutlinedButton(
                            key: const Key('login-create-account'),
                            onPressed: _loading ? null : () => context.go('/register'),
                            child: VmBusy(busy: _loading, child: Text(ref.watch(appStringsProvider).t(
                                'Create account', 'അക്കൗണ്ട് ഉണ്ടാക്കുക'))),
                          ),
                        ),
                        if (AppConfig.allowDemoMode) ...[
                          const SizedBox(height: 10),
                          SizedBox(
                            width: double.infinity,
                            child: OutlinedButton(
                              onPressed: _loading ? null : _demo,
                              child: VmBusy(busy: _loading, child: const Text('Enter demo mode')),
                            ),
                          ),
                        ],
                        if (_error != null) ...[
                          const SizedBox(height: 12),
                          Text(
                            _error!,
                            style: TextStyle(color: VmColors.danger),
                          ),
                        ],
                      ],
                    ),
                    ),
                  ),
                ],
              ),
            ),
            ),
            ),
            ),
          ),
        ],
      ),
    );
  }
}
