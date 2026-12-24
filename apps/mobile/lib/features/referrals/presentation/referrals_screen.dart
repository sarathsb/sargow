import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/referrals_api.dart';

import '../../../core/ui/loading.dart';
String referralErrorText(AppStrings s, Object e) {
  if (e is DioException) {
    final data = e.response?.data;
    final code = data is Map
        ? (data['error'] is Map ? (data['error'] as Map)['code'] : data['code'])
        : null;
    switch (code) {
      case 'REFERRAL_CODE_UNKNOWN':
        return s.t('That code does not exist.', 'ആ കോഡ് നിലവിലില്ല.');
      case 'REFERRAL_OWN_CODE':
        return s.t(
          'You cannot use your own code.',
          'സ്വന്തം കോഡ് ഉപയോഗിക്കാനാവില്ല.',
        );
      case 'REFERRAL_ALREADY_USED':
        return s.t(
          'You have already used a code.',
          'നിങ്ങൾ ഇതിനകം ഒരു കോഡ് ഉപയോഗിച്ചു.',
        );
      case 'REFERRAL_TOO_LATE':
        return s.t(
          'Codes work only in your first two weeks.',
          'കോഡുകൾ ആദ്യ രണ്ടാഴ്ച മാത്രമേ പ്രവർത്തിക്കൂ.',
        );
      case 'REFERRAL_ADULTS_ONLY':
        return s.t(
          'Referral rewards are for adults. Ask a parent to join.',
          'റഫറൽ സമ്മാനങ്ങൾ മുതിർന്നവർക്കാണ്. രക്ഷിതാവിനോട് ചേരാൻ പറയൂ.',
        );
    }
  }
  return s.t(
    'Something went wrong. Try again.',
    'എന്തോ പിഴച്ചു. വീണ്ടും ശ്രമിക്കൂ.',
  );
}

/// Invite friends: share your code, or enter a friend's code once.
class ReferralsScreen extends ConsumerStatefulWidget {
  const ReferralsScreen({super.key});

  @override
  ConsumerState<ReferralsScreen> createState() => _ReferralsScreenState();
}

class _ReferralsScreenState extends ConsumerState<ReferralsScreen> {
  final _code = TextEditingController();
  ReferralInfo? _info;
  bool _loading = true;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final i = await ref.read(referralsApiProvider).mine();
      if (!mounted) return;
      setState(() {
        _info = i;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t('Could not load this.', 'ലോഡ് ചെയ്യാനായില്ല.');
        _loading = false;
      });
    }
  }

  Future<void> _redeem() async {
    final code = _code.text.trim();
    if (code.length < 4 || _busy) return;
    setState(() => _busy = true);
    final s = ref.read(appStringsProvider);
    try {
      final i = await ref.read(referralsApiProvider).redeem(code);
      if (!mounted) return;
      _code.clear();
      setState(() => _info = i);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(referralErrorText(s, e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final i = _info;
    return Scaffold(
      appBar: AppBar(
        title: Text(s.t('Invite friends', 'കൂട്ടുകാരെ ക്ഷണിക്കൂ')),
      ),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: false,
        child: i == null
            ? const SizedBox.shrink()
            : ListView(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
                children: [
                  if (!i.eligible)
                    VmCard(
                      radius: 16,
                      padding: const EdgeInsets.all(16),
                      child: Text(
                        s.t(
                          'Invite rewards are for adults. A parent can invite friends and earn free premium days.',
                          'ക്ഷണ സമ്മാനങ്ങൾ മുതിർന്നവർക്കാണ്. രക്ഷിതാവിന് കൂട്ടുകാരെ ക്ഷണിച്ച് സൗജന്യ പ്രീമിയം ദിവസങ്ങൾ നേടാം.',
                        ),
                        key: const ValueKey('not-eligible'),
                      ),
                    )
                  else ...[
                    Text(
                      s.t(
                        'You and your friend each get ${i.rewardDays} days of premium when they finish their first quiz.',
                        'കൂട്ടുകാരൻ ആദ്യ ക്വിസ് പൂർത്തിയാക്കുമ്പോൾ നിങ്ങൾക്കും അവർക്കും ${i.rewardDays} ദിവസം പ്രീമിയം.',
                      ),
                    ),
                    const SizedBox(height: 12),
                    VmCard(
                      radius: 16,
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        children: [
                          Text(
                            i.code ?? '',
                            key: const ValueKey('my-code'),
                            style: const TextStyle(
                              fontSize: 28,
                              letterSpacing: 4,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              OutlinedButton(
                                key: const ValueKey('copy-code'),
                                onPressed: () => Clipboard.setData(
                                  ClipboardData(text: i.code ?? ''),
                                ),
                                child: Text(s.t('Copy', 'പകർത്തൂ')),
                              ),
                              const SizedBox(width: 8),
                              FilledButton(
                                key: const ValueKey('share-code'),
                                onPressed: () => SharePlus.instance.share(
                                  ShareParams(
                                    text: s.t(
                                      'Join me on Sargow and learn together. Use my code ${i.code} for free premium days.',
                                      'Sargow-ൽ എന്നോടൊപ്പം ചേരൂ. സൗജന്യ പ്രീമിയം ദിവസങ്ങൾക്ക് എന്റെ കോഡ് ${i.code} ഉപയോഗിക്കൂ.',
                                    ),
                                  ),
                                ),
                                child: Text(s.t('Share', 'പങ്കിടൂ')),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      s.t(
                        'Invited ${i.invited} · rewarded ${i.rewarded} · ${i.earnedDays} days earned',
                        'ക്ഷണിച്ചത് ${i.invited} · സമ്മാനം ${i.rewarded} · നേടിയത് ${i.earnedDays} ദിവസം',
                      ),
                      key: const ValueKey('stats'),
                      style: TextStyle(color: VmColors.muted),
                    ),
                    const SizedBox(height: 24),
                    if (i.referredBy)
                      Text(
                        i.referredRewarded
                            ? s.t(
                                'Your friend\'s code gave you ${i.rewardDays} free days.',
                                'കൂട്ടുകാരന്റെ കോഡ് നിങ്ങൾക്ക് ${i.rewardDays} സൗജന്യ ദിവസം നൽകി.',
                              )
                            : s.t(
                                'Finish a quiz to get your free days.',
                                'സൗജന്യ ദിവസങ്ങൾ നേടാൻ ഒരു ക്വിസ് പൂർത്തിയാക്കൂ.',
                              ),
                        key: const ValueKey('referred'),
                      )
                    else ...[
                      Text(
                        s.t(
                          'Have a friend\'s code?',
                          'കൂട്ടുകാരന്റെ കോഡ് ഉണ്ടോ?',
                        ),
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: TextField(
                              key: const ValueKey('friend-code'),
                              controller: _code,
                              textCapitalization: TextCapitalization.characters,
                              maxLength: 16,
                              decoration: InputDecoration(
                                labelText: s.t('Code', 'കോഡ്'),
                                counterText: '',
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          FilledButton(
                            key: const ValueKey('redeem'),
                            onPressed: _busy ? null : _redeem,
                            child: VmBusy(busy: _busy, child: Text(s.t('Apply', 'ഉപയോഗിക്കൂ'))),
                          ),
                        ],
                      ),
                    ],
                  ],
                ],
              ),
      ),
    );
  }
}
