import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/certificates_api.dart';

/// Certificates earned (league champion, Diamond league), each with a QR anyone can scan to check it.
class CertificatesScreen extends ConsumerStatefulWidget {
  const CertificatesScreen({super.key});

  @override
  ConsumerState<CertificatesScreen> createState() => _CertificatesScreenState();
}

class _CertificatesScreenState extends ConsumerState<CertificatesScreen> {
  List<Certificate> _certs = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await ref.read(certificatesApiProvider).list();
      if (!mounted) return;
      setState(() {
        _certs = list;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t(
              'Could not load certificates.',
              'സർട്ടിഫിക്കറ്റുകൾ ലോഡ് ചെയ്യാനായില്ല.',
            );
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    String pick(Map<String, String> m) =>
        (s.ml ? m['ml'] : null) ?? m['en'] ?? '';
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Certificates', 'സർട്ടിഫിക്കറ്റുകൾ'))),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: _certs.isEmpty,
        emptyTitle: s.t('No certificates yet', 'സർട്ടിഫിക്കറ്റുകൾ ഇല്ല'),
        emptyMessage: s.t(
          'Win your weekly league or reach Diamond to earn one.',
          'ആഴ്ചയിലെ ലീഗ് ജയിക്കുകയോ ഡയമണ്ടിൽ എത്തുകയോ ചെയ്താൽ ഒന്ന് ലഭിക്കും.',
        ),
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
            children: [
              for (final c in _certs)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: VmCard(
                    radius: 16,
                    padding: const EdgeInsets.all(16),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                pick(c.title),
                                key: ValueKey('title-${c.code}'),
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                              const SizedBox(height: 4),
                              Text(
                                pick(c.detail),
                                style: TextStyle(color: VmColors.muted),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                '${c.issuedAt.toIso8601String().substring(0, 10)} · ${c.code}',
                                style: TextStyle(
                                  color: VmColors.muted,
                                  fontSize: 12,
                                ),
                              ),
                              TextButton(
                                key: ValueKey('share-${c.code}'),
                                onPressed: () => SharePlus.instance.share(
                                  ShareParams(
                                    text: s.t(
                                      'My Sargow certificate: ${pick(c.title)}. Check it: ${c.verifyUrl}',
                                      'എന്റെ Sargow സർട്ടിഫിക്കറ്റ്: ${pick(c.title)}. പരിശോധിക്കൂ: ${c.verifyUrl}',
                                    ),
                                  ),
                                ),
                                child: Text(s.t('Share', 'പങ്കിടൂ')),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 12),
                        Image.network(
                          c.qrUrl,
                          key: ValueKey('qr-${c.code}'),
                          width: 88,
                          height: 88,
                          errorBuilder: (_, _, _) => const SizedBox(
                            width: 88,
                            height: 88,
                            child: Icon(Icons.qr_code_2),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
