import 'package:dio/dio.dart';
import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/network/api_client.dart';
import '../../core/session/session_provider.dart';
import '../read_aloud/read_aloud.dart';

final _wordProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, String>((ref, word) async {
      final res = await ref
          .watch(apiClientProvider)
          .get('/dictionary/${Uri.encodeComponent(word)}');
      return Map<String, dynamic>.from(res['data'] as Map);
    });

/// English word meanings.
class DictionaryScreen extends ConsumerStatefulWidget {
  const DictionaryScreen({super.key, this.initialWord, this.title});

  /// Opens on this word, with no search box.
  final String? initialWord;
  final String? title;

  @override
  ConsumerState<DictionaryScreen> createState() => _DictionaryScreenState();
}

class _DictionaryScreenState extends ConsumerState<DictionaryScreen> {
  final _text = TextEditingController();
  late String _word = widget.initialWord ?? '';

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  void _search() => setState(() => _word = _text.text.trim().toLowerCase());

  String _problem(AppStrings s, Object error) {
    final status = error is DioException ? error.response?.statusCode : null;
    return switch (status) {
      404 => s.t('Word not found. Check the spelling.', 'വാക്ക് കണ്ടില്ല.'),
      400 => s.t('Type one English word.', 'ഒരു ഇംഗ്ലീഷ് വാക്ക് എഴുതൂ.'),
      _ => s.t('Could not look it up. Try again.', 'വീണ്ടും ശ്രമിക്കൂ.'),
    };
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final demo = ref.watch(sessionProvider).isDemo;
    final result = _word.isEmpty || demo
        ? null
        : ref.watch(_wordProvider(_word));
    return Scaffold(
      appBar: AppBar(title: Text(widget.title ?? s.t('Dictionary', 'നിഘണ്ടു'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (demo)
            Text(s.t('Sign in to use the dictionary.', 'സൈൻ ഇൻ ചെയ്യൂ.'))
          else if (widget.initialWord == null)
            TextField(
              controller: _text,
              autocorrect: false,
              maxLength: 40,
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => _search(),
              decoration: InputDecoration(
                labelText: s.t('English word', 'ഇംഗ്ലീഷ് വാക്ക്'),
                counterText: '',
                suffixIcon: IconButton(
                  icon: const Icon(CupertinoIcons.search),
                  tooltip: s.t('Search', 'തിരയുക'),
                  onPressed: _search,
                ),
              ),
            ),
          if (result != null)
            ...result.when(
              loading: () => const [LinearProgressIndicator()],
              error: (error, _) => [
                TextButton(
                  onPressed: () => ref.invalidate(_wordProvider(_word)),
                  child: Text(_problem(s, error)),
                ),
              ],
              data: (entry) => _entry(s, entry),
            ),
        ],
      ),
    );
  }

  List<Widget> _entry(AppStrings s, Map<String, dynamic> entry) {
    final theme = Theme.of(context).textTheme;
    return [
      const SizedBox(height: 12),
      Row(
        children: [
          Expanded(child: Text('${entry['word']}', style: theme.headlineSmall)),
          ReadAloudButton(
            text: [
              '${entry['word']}',
              for (final m in (entry['meanings'] as List).cast<Map>())
                for (final d in (m['definitions'] as List).cast<Map>())
                  '${d['text']}',
            ].join('. '),
          ),
        ],
      ),
      if (entry['phonetic'] != null) Text('${entry['phonetic']}'),
      for (final m in (entry['meanings'] as List).cast<Map>()) ...[
        const SizedBox(height: 12),
        Text('${m['partOfSpeech']}', style: theme.titleSmall),
        for (final d in (m['definitions'] as List).cast<Map>()) ...[
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text('• ${d['text']}'),
          ),
          if (d['example'] != null)
            Text('“${d['example']}”', style: theme.bodySmall),
        ],
        if ((m['synonyms'] as List).isNotEmpty)
          Text(
            '${s.t('Similar', 'സമാനം')}: ${(m['synonyms'] as List).join(', ')}',
          ),
      ],
      const SizedBox(height: 16),
      // The licence asks for the source to be named.
      Text(
        [
          'Wiktionary',
          if (entry['license'] != null) '${entry['license']}',
          if (entry['source'] != null) '${entry['source']}',
        ].join(' · '),
        style: theme.bodySmall,
      ),
    ];
  }
}
