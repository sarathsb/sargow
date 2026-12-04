import 'dart:async';

import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/demo/demo_repository.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/material_kind.dart';
import '../../learn/data/learn_repository.dart';
import '../../offline/saved_notes.dart';
import '../../read_aloud/read_aloud.dart';
import 'note_reader.dart';
import 'viewers/material_opener.dart';

class MaterialDetailScreen extends ConsumerStatefulWidget {
  const MaterialDetailScreen({super.key, required this.materialId});

  final String materialId;

  @override
  ConsumerState<MaterialDetailScreen> createState() =>
      _MaterialDetailScreenState();
}

class _MaterialDetailScreenState extends ConsumerState<MaterialDetailScreen> {
  Map<String, dynamic>? _item;
  bool _loading = true;
  String? _error;
  bool _bookmarking = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  String _titleOf(dynamic value) {
    if (value is Map) {
      return (value['en'] ?? value.values.firstOrNull ?? '').toString();
    }
    return value?.toString() ?? 'Material';
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      final match = demoRepository
          .studyMaterials()
          .cast<Map<String, dynamic>?>()
          .firstWhere(
            (e) => e?['id'] == widget.materialId,
            orElse: () => demoRepository.studyMaterials().first,
          );
      setState(() {
        _item = match;
        _loading = false;
      });
      return;
    }
    try {
      final res = await ref
          .read(apiClientProvider)
          .get('/study-materials/${widget.materialId}');
      final item = Map<String, dynamic>.from(res['data'] as Map);
      if (!mounted) return;
      setState(() {
        _item = item;
        _loading = false;
      });
      unawaited(ref.read(lastItemProvider.notifier).remember(
            LastItem(
              kind: LastKind.material,
              id: widget.materialId,
              title: vmLocalized(item['title'],
                  ml: ref.read(appStringsProvider).ml),
              subject: MaterialKind.fromJson(item).apiName,
            ),
          ));
    } catch (_) {
      setState(() {
        _error = 'Unable to open this material.';
        _loading = false;
      });
    }
  }

  Future<void> _bookmark() async {
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      setState(
        () => _message = 'Demo mode — bookmarks are not saved to the server.',
      );
      return;
    }
    setState(() => _bookmarking = true);
    try {
      await ref
          .read(apiClientProvider)
          .post(
            '/users/me/bookmarks',
            data: {
              'entityType': 'MATERIAL',
              'entityId': widget.materialId,
              'title': _item?['title'] ?? {'en': 'Material'},
              'meta': {
                'materialType': _item?['materialType'],
                'isPremium': _item?['isPremium'],
              },
            },
          );
      setState(() => _message = 'Saved to bookmarks');
    } catch (_) {
      setState(() => _message = 'Could not bookmark (maybe already saved).');
    } finally {
      setState(() => _bookmarking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final title = _titleOf(_item?['title']);
    final summary = _item?['description'] ?? _item?['blurb'];
    // No description means no line, not the 'Material' title fallback.
    final description = summary == null ? '' : _titleOf(summary);
    final versions = (_item?['versions'] as List?) ?? [];
    final latest = versions.isNotEmpty
        ? Map<String, dynamic>.from(versions.first as Map)
        : null;
    final kind = MaterialKind.fromJson(_item ?? const {});

    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: const Text('Material'),
        actions: [
          IconButton(
            onPressed: _bookmarking ? null : _bookmark,
            icon: const Icon(CupertinoIcons.bookmark),
          ),
        ],
      ),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (session.isDemo) const DemoBanner(),
            if (_message != null) ...[
              VmChip(_message!, accent: true),
              const SizedBox(height: 12),
            ],
            Text(title, style: Theme.of(context).textTheme.headlineMedium),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: [
                VmChip(labelForKind(kind, ref.watch(appStringsProvider))),
                if (_item?['isPremium'] == true)
                  const VmChip('Premium', accent: true),
              ],
            ),
            const SizedBox(height: 16),
            Text(
              description.isEmpty
                  ? (kind == MaterialKind.note
                        ? ''
                        : ref
                              .watch(appStringsProvider)
                              .t(
                                'Tap Open to view it.',
                                'കാണാൻ "തുറക്കുക" അമർത്തുക.',
                              ))
                  : description,
              style: Theme.of(context).textTheme.bodyLarge,
            ),
            if (latest != null && vmLocalized(latest['body']).isNotEmpty) ...[
              const SizedBox(height: 20),
              VmSectionHeader(
                title: ref.watch(appStringsProvider).t('Notes', 'നോട്ടുകൾ'),
              ),
              const SizedBox(height: 8),
              ...[
                NoteReader(
                  noteId: widget.materialId,
                  title: title,
                  body: vmLocalized(
                    latest['body'],
                    ml: ref.watch(appStringsProvider).ml,
                  ),
                  canShare: _item?['isPremium'] != true,
                ),
                const SizedBox(height: 10),
                ReadAloudButton(
                  text: vmLocalized(
                    latest['body'],
                    ml: ref.watch(appStringsProvider).ml,
                  ),
                ),
                const SizedBox(height: 8),
                SaveOfflineButton(
                  note: SavedNote(
                    id: widget.materialId,
                    title: title,
                    body: vmLocalized(
                      latest['body'],
                      ml: ref.watch(appStringsProvider).ml,
                    ),
                    premium: _item?['isPremium'] == true,
                  ),
                ),
              ],
            ],
            if (_item != null && kind != MaterialKind.note) ...[
              const SizedBox(height: 16),
              FilledButton.icon(
                onPressed: () => openMaterial(
                  context,
                  ref,
                  id: widget.materialId,
                  title: title,
                ),
                icon: Icon(iconForKind(kind)),
                label: Text(
                  ref.watch(appStringsProvider).t('Open', 'തുറക്കുക'),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

extension _FirstOrNull on Iterable {
  dynamic get firstOrNull => isEmpty ? null : first;
}
