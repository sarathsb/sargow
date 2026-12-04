import 'package:dio/dio.dart';
import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/network/api_client.dart';
import '../../core/session/session_provider.dart';
import '../dictionary/dictionary_screen.dart';
import 'reference_data.dart';

/// `data` of a lookup call, by path.
final lookupProvider = FutureProvider.autoDispose.family<Object?, String>((
  ref,
  path,
) async {
  final res = await ref.watch(apiClientProvider).get(path);
  return res['data'];
});

/// Loading, error with retry, then the rows made from the answer.
class _Lookup extends ConsumerWidget {
  const _Lookup({required this.path, required this.rows});

  final String path;
  final List<Widget> Function(Object data) rows;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    if (ref.watch(sessionProvider).isDemo) {
      return Text(s.t('Sign in to use this.', 'സൈൻ ഇൻ ചെയ്യൂ.'));
    }
    return ref
        .watch(lookupProvider(path))
        .when(
          loading: () => const LinearProgressIndicator(),
          error: (error, _) => TextButton(
            onPressed: () => ref.invalidate(lookupProvider(path)),
            child: Text(
              error is DioException && error.response?.statusCode == 404
                  ? s.t('Nothing found.', 'ഒന്നും കണ്ടില്ല.')
                  : s.t('Could not load. Retry', 'വീണ്ടും ശ്രമിക്കൂ'),
            ),
          ),
          data: (data) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: data == null
                ? [Text(s.t('Nothing today.', 'ഇന്ന് ഒന്നുമില്ല.'))]
                : rows(data),
          ),
        );
  }
}

class _Page extends StatelessWidget {
  const _Page(this.title, this.children);

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title)),
    body: ListView(padding: const EdgeInsets.all(16), children: children),
  );
}

class WordScreen extends ConsumerWidget {
  const WordScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return DictionaryScreen(
      initialWord: wordFor(DateTime.now()),
      title: s.t('Word of the day', 'ഇന്നത്തെ വാക്ക്'),
    );
  }
}

class OnThisDayScreen extends ConsumerWidget {
  const OnThisDayScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return _Page(s.t('On this day', 'ചരിത്രത്തിൽ ഇന്ന്'), [
      _Lookup(
        path: '/lookups/on-this-day',
        rows: (data) => [
          for (final e in (data as List).cast<Map>())
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: Text('${e['year']}'),
              title: Text('${e['text']}'),
            ),
          const Text('Wikipedia · CC BY-SA 4.0'),
        ],
      ),
    ]);
  }
}

/// A search box above whatever the search returns.
class _SearchPage extends StatefulWidget {
  const _SearchPage({
    required this.title,
    required this.label,
    required this.path,
    required this.rows,
  });

  final String title;
  final String label;
  final String Function(String query) path;
  final List<Widget> Function(Object data) rows;

  @override
  State<_SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<_SearchPage> {
  String _query = '';

  @override
  Widget build(BuildContext context) => _Page(widget.title, [
    TextField(
      maxLength: 80,
      textInputAction: TextInputAction.search,
      decoration: InputDecoration(
        labelText: widget.label,
        counterText: '',
        suffixIcon: const Icon(CupertinoIcons.search),
      ),
      onSubmitted: (v) => setState(() => _query = v.trim()),
    ),
    if (_query.length > 1)
      _Lookup(path: widget.path(_query), rows: widget.rows),
  ]);
}

class CompoundScreen extends ConsumerWidget {
  const CompoundScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return _SearchPage(
      title: s.t('Chemical compounds', 'രാസ സംയുക്തങ്ങൾ'),
      label: s.t('Compound name in English', 'സംയുക്തത്തിന്റെ പേര്'),
      path: (q) => '/lookups/compounds/${Uri.encodeComponent(q)}',
      rows: (data) {
        final c = data as Map;
        return [
          ListTile(
            title: Text('${c['formula']}'),
            subtitle: Text(s.t('Formula', 'രാസസൂത്രം')),
          ),
          ListTile(
            title: Text('${c['weight']}'),
            subtitle: Text(s.t('Molecular mass', 'തന്മാത്രാ ഭാരം')),
          ),
          if (c['iupacName'] != null)
            ListTile(
              title: Text('${c['iupacName']}'),
              subtitle: const Text('IUPAC'),
            ),
          const Text('PubChem'),
        ];
      },
    );
  }
}

class BooksScreen extends ConsumerWidget {
  const BooksScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return _SearchPage(
      title: s.t('Book finder', 'പുസ്തകം കണ്ടെത്താം'),
      label: s.t('Title or author', 'പേര് അല്ലെങ്കിൽ എഴുത്തുകാരൻ'),
      path: (q) => '/lookups/books?q=${Uri.encodeQueryComponent(q)}',
      rows: (data) => [
        if ((data as List).isEmpty)
          Text(s.t('Nothing found.', 'ഒന്നും കണ്ടില്ല.')),
        for (final b in data.cast<Map>())
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text('${b['title']}'),
            subtitle: Text(
              [
                if (b['author'] != null) '${b['author']}',
                if (b['year'] != null) '${b['year']}',
              ].join(' · '),
            ),
          ),
        const Text('Open Library'),
      ],
    );
  }
}

class PictureScreen extends ConsumerWidget {
  const PictureScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return _Page(s.t('Science picture', 'ശാസ്ത്ര ചിത്രം'), [
      _Lookup(
        path: '/lookups/science-picture',
        rows: (data) {
          final p = data as Map;
          return [
            Image.network(
              '${p['imageUrl']}',
              errorBuilder: (context, error, stack) =>
                  Text(s.t('Picture did not load.', 'ചിത്രം ലോഡ് ആയില്ല.')),
            ),
            const SizedBox(height: 8),
            Text(
              '${p['title']}',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            Text('${p['explanation']}'),
            const SizedBox(height: 8),
            const Text('NASA Astronomy Picture of the Day'),
          ];
        },
      ),
    ]);
  }
}
