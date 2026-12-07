import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart' hide Badge;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/badges_api.dart';

/// Badge shelf (FR-LDR-04): earned badges first, then progress on the rest.
class BadgesScreen extends ConsumerStatefulWidget {
  const BadgesScreen({super.key});

  @override
  ConsumerState<BadgesScreen> createState() => _BadgesScreenState();
}

class _BadgesScreenState extends ConsumerState<BadgesScreen> {
  List<Badge> _badges = const [];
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
      final list = await ref.read(badgesApiProvider).load();
      if (!mounted) return;
      setState(() {
        _badges = list.badges;
        _loading = false;
      });
      if (list.newlyEarned.isNotEmpty) {
        final s = ref.read(appStringsProvider);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              s.t(
                'New badge earned! (${list.newlyEarned.length})',
                'പുതിയ ബാഡ്ജ് ലഭിച്ചു! (${list.newlyEarned.length})',
              ),
            ),
          ),
        );
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t('Could not load badges.', 'ബാഡ്ജുകൾ ലോഡ് ചെയ്യാനായില്ല.');
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    String pick(Map<String, String> m) =>
        (s.ml ? m['ml'] : null) ?? m['en'] ?? '';
    final earned = _badges.where((b) => b.earned).toList();
    final locked = _badges.where((b) => !b.earned).toList();

    return Scaffold(
      appBar: AppBar(title: Text(s.t('My badges', 'എന്റെ ബാഡ്ജുകൾ'))),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: _badges.isEmpty,
        emptyTitle: s.t('No badges yet', 'ബാഡ്ജുകൾ ഇല്ല'),
        emptyMessage: s.t(
          'Finish a quiz to earn your first badge.',
          'ആദ്യ ബാഡ്ജ് നേടാൻ ഒരു ക്വിസ് പൂർത്തിയാക്കൂ.',
        ),
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
            children: [
              Text(
                s.t(
                  '${earned.length} of ${_badges.length} earned',
                  '${_badges.length}-ൽ ${earned.length} എണ്ണം നേടി',
                ),
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 12),
              for (final (i, b) in [...earned, ...locked].indexed)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: VmReveal(
                    index: i,
                    child: VmCard(
                      radius: 16,
                      padding: const EdgeInsets.all(14),
                      child: Row(
                        children: [
                          VmIconTile(
                            icon: b.earned
                                ? CupertinoIcons.star_circle_fill
                                : CupertinoIcons.lock,
                            color: b.earned ? VmColors.marigold : VmColors.sand,
                            foreground: b.earned
                                ? VmColors.navy
                                : VmColors.muted,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  pick(b.title),
                                  style: TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w600,
                                    color: VmColors.ink,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  pick(b.description),
                                  style: TextStyle(color: VmColors.muted),
                                ),
                                if (!b.earned) ...[
                                  const SizedBox(height: 8),
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(4),
                                    child: LinearProgressIndicator(
                                      value: b.current / b.target,
                                      minHeight: 6,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    '${b.current} / ${b.target}',
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: VmColors.muted,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ],
                      ),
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
