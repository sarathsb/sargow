import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/demo/demo_repository.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';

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
      final match = demoRepository.studyMaterials().cast<Map<String, dynamic>?>().firstWhere(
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
      setState(() {
        _item = Map<String, dynamic>.from(res['data'] as Map);
        _loading = false;
      });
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
      setState(() => _message = 'Demo mode — bookmarks are not saved to the server.');
      return;
    }
    setState(() => _bookmarking = true);
    try {
      await ref.read(apiClientProvider).post(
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
    final description = _titleOf(_item?['description'] ?? _item?['blurb']);
    final versions = (_item?['versions'] as List?) ?? [];
    final latest = versions.isNotEmpty
        ? Map<String, dynamic>.from(versions.first as Map)
        : null;

    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: const Text('Material'),
        actions: [
          IconButton(
            onPressed: _bookmarking ? null : _bookmark,
            icon: const Icon(Icons.bookmark_add_outlined),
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
                VmChip(_item?['materialType']?.toString() ?? 'NOTES'),
                if (_item?['isPremium'] == true)
                  const VmChip('Premium', accent: true),
              ],
            ),
            const SizedBox(height: 16),
            Text(
              description.isEmpty
                  ? 'Open the latest version below. Premium gating is enforced by the server.'
                  : description,
              style: Theme.of(context).textTheme.bodyLarge,
            ),
            if (latest != null) ...[
              const SizedBox(height: 20),
              const VmSectionHeader(title: 'Latest version'),
              const SizedBox(height: 8),
              if (vmLocalized(latest['body']).isNotEmpty) ...[
                VmCard(
                  child: Text(
                    vmLocalized(
                      latest['body'],
                      ml: ref.watch(appStringsProvider).ml,
                    ),
                    style: const TextStyle(
                      fontSize: 15,
                      height: 1.55,
                      color: VmColors.inkSoft,
                    ),
                  ),
                ),
                const SizedBox(height: 10),
              ],
              ListTile(
                tileColor: Colors.white,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                  side: const BorderSide(color: VmColors.line),
                ),
                title: Text('Version ${latest['version'] ?? 1}'),
                subtitle: Text(
                  latest['media'] != null
                      ? 'File attached'
                      : (latest['body'] != null
                          ? 'Text content available'
                          : 'No file body'),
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
