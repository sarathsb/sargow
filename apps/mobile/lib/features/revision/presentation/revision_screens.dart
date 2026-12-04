import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/toast.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../exam_prep/data/exam_prep_api.dart';
import '../data/revision_api.dart';

final _decksProvider = FutureProvider.autoDispose
    .family<List<Map<String, dynamic>>, (String, String)>(
      (ref, q) => ref.watch(revisionApiProvider).decks(q.$1, q.$2),
    );

final _cardsProvider = FutureProvider.autoDispose
    .family<List<Map<String, dynamic>>, (String?, String?)>((ref, q) {
      final api = ref.watch(revisionApiProvider);
      final topicId = q.$1;
      return topicId == null ? api.due() : api.cards(topicId, q.$2!);
    });

/// Flashcards, answer writing and viva questions, by chapter.
class RevisionScreen extends ConsumerStatefulWidget {
  const RevisionScreen({super.key});

  @override
  ConsumerState<RevisionScreen> createState() => _RevisionScreenState();
}

class _RevisionScreenState extends ConsumerState<RevisionScreen> {
  String _kind = 'FLASH';

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final query = (ref.watch(prepTrackProvider) ?? '', _kind);
    final decks = ref.watch(_decksProvider(query));
    final list = decks.valueOrNull ?? const [];
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Revision cards', 'റിവിഷൻ കാർഡുകൾ'))),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(8),
            child: Wrap(
              spacing: 8,
              children: [
                for (final (kind, label) in [
                  ('FLASH', s.t('Flashcards', 'ഫ്ലാഷ് കാർഡ്')),
                  ('ANSWER', s.t('Write answers', 'ഉത്തരം എഴുതാം')),
                  ('VIVA', s.t('Viva', 'വൈവ')),
                ])
                  ChoiceChip(
                    label: Text(label),
                    selected: _kind == kind,
                    onSelected: (_) => setState(() => _kind = kind),
                  ),
              ],
            ),
          ),
          ListTile(
            leading: const Icon(CupertinoIcons.clock),
            title: Text(s.t('Due for revision', 'ആവർത്തിക്കാനുള്ളവ')),
            trailing: const Icon(CupertinoIcons.chevron_forward, size: 16),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => CardDeckScreen(
                  title: s.t('Due for revision', 'ആവർത്തിക്കാനുള്ളവ'),
                ),
              ),
            ),
          ),
          Expanded(
            child: AsyncStateView(
              loading: decks.isLoading,
              error: decks.hasError
                  ? s.t(
                      'Could not load. Check your connection.',
                      'ലോഡ് ആയില്ല.',
                    )
                  : null,
              onRetry: () => ref.invalidate(_decksProvider(query)),
              isEmpty: decks.hasValue && list.isEmpty,
              emptyTitle: s.t('No cards yet', 'കാർഡുകൾ ഇല്ല'),
              emptyMessage: '',
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  for (final d in list)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(vmLocalized(d['name'], ml: s.ml)),
                      subtitle: Text(
                        '${vmLocalized(d['subjectName'], ml: s.ml)} · '
                        '${d['count']}',
                      ),
                      trailing: const Icon(
                        CupertinoIcons.chevron_forward,
                        size: 16,
                      ),
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => CardDeckScreen(
                            topicId: d['topicId'] as String,
                            kind: _kind,
                            title: vmLocalized(d['name'], ml: s.ml),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// One card at a time: think or write, show the answer, say how it went.
class CardDeckScreen extends ConsumerStatefulWidget {
  const CardDeckScreen({
    super.key,
    this.topicId,
    this.kind,
    required this.title,
  });

  /// No chapter: the cards that are due, from anywhere.
  final String? topicId;
  final String? kind;
  final String title;

  @override
  ConsumerState<CardDeckScreen> createState() => _CardDeckScreenState();
}

class _CardDeckScreenState extends ConsumerState<CardDeckScreen> {
  int _at = 0;
  bool _shown = false;

  void _next(String id, {required bool known}) {
    final s = ref.read(appStringsProvider);
    final overlay = Overlay.of(context, rootOverlay: true);
    // The pile moves on at once; only a failure needs saying.
    ref.read(revisionApiProvider).review(id, known: known).catchError((_) {
      VmToast.showOn(
        overlay,
        s.t('Could not save that card.', 'കാർഡ് സേവ് ആയില്ല.'),
        type: VmToastType.error,
      );
    });
    setState(() {
      _at++;
      _shown = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final query = (widget.topicId, widget.kind);
    final cards = ref.watch(_cardsProvider(query));
    final pile = cards.valueOrNull ?? const [];
    final card = _at < pile.length ? pile[_at] : null;
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: AsyncStateView(
        loading: cards.isLoading,
        error: cards.hasError
            ? s.t('Could not load. Check your connection.', 'ലോഡ് ആയില്ല.')
            : null,
        onRetry: () => ref.invalidate(_cardsProvider(query)),
        isEmpty: cards.hasValue && pile.isEmpty,
        emptyTitle: widget.topicId == null
            ? s.t('Nothing due today', 'ഇന്ന് ഒന്നുമില്ല')
            : s.t('No cards yet', 'കാർഡുകൾ ഇല്ല'),
        emptyMessage: '',
        child: card == null
            ? Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(s.t('All cards done', 'എല്ലാം പൂർത്തിയായി')),
                    const SizedBox(height: 12),
                    FilledButton(
                      onPressed: () {
                        ref.invalidate(_cardsProvider(query));
                        setState(() => _at = 0);
                      },
                      child: Text(s.t('Go again', 'വീണ്ടും')),
                    ),
                  ],
                ),
              )
            : _card(s, card, pile.length),
      ),
    );
  }

  Widget _card(AppStrings s, Map<String, dynamic> card, int total) {
    final id = card['id'] as String;
    final image = card['imageUrl'] as String?;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          [
            '${_at + 1} / $total',
            if (card['marks'] != null)
              s.t('${card['marks']} marks', '${card['marks']} മാർക്ക്'),
          ].join(' · '),
        ),
        const SizedBox(height: 8),
        if (image != null)
          Image.network(
            image,
            errorBuilder: (context, error, stack) =>
                Text(s.t('Picture did not load.', 'ചിത്രം ലോഡ് ആയില്ല.')),
          ),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Text(
              vmLocalized(card['front'], ml: s.ml),
              style: Theme.of(context).textTheme.titleMedium,
            ),
          ),
        ),
        if (!_shown) ...[
          if (widget.kind == 'ANSWER')
            Padding(
              padding: const EdgeInsets.all(8),
              child: Text(
                s.t(
                  'Write your answer on paper, then compare.',
                  'ഉത്തരം കടലാസിൽ എഴുതി താരതമ്യം ചെയ്യൂ.',
                ),
              ),
            ),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: () => setState(() => _shown = true),
            child: Text(s.t('Show answer', 'ഉത്തരം കാണുക')),
          ),
        ] else ...[
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Text(vmLocalized(card['back'], ml: s.ml)),
            ),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => _next(id, known: false),
                  child: Text(s.t('Again', 'വീണ്ടും വേണം')),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: FilledButton(
                  onPressed: () => _next(id, known: true),
                  child: Text(s.t('Got it', 'അറിയാം')),
                ),
              ),
            ],
          ),
        ],
      ],
    );
  }
}
