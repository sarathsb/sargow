import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../study_material/data/material_kind.dart';
import '../../study_material/presentation/viewers/material_opener.dart';
import '../data/learn_repository.dart';

/// Read then Practise for a weak chapter. The sheet stays open underneath, so
/// coming back from reading leaves the quiz one tap away.
Future<void> showFixChapterSheet(
  BuildContext context, {
  required String trackSlug,
  required String topicId,
  required String title,
}) {
  return showModalBottomSheet<void>(
    context: context,
    useRootNavigator: true,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) =>
        _FixChapterSheet(trackSlug: trackSlug, topicId: topicId, title: title),
  );
}

class _FixChapterSheet extends ConsumerStatefulWidget {
  const _FixChapterSheet({
    required this.trackSlug,
    required this.topicId,
    required this.title,
  });

  final String trackSlug;
  final String topicId;
  final String title;

  @override
  ConsumerState<_FixChapterSheet> createState() => _FixChapterSheetState();
}

class _FixChapterSheetState extends ConsumerState<_FixChapterSheet> {
  Map<String, dynamic>? _read;
  String? _quizId;
  bool _loading = true;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final repo = ref.read(learnRepositoryProvider);
    try {
      final (materials, quizzes) = await (
        repo.chapterMaterials(widget.topicId),
        repo.chapterQuizzes(widget.topicId),
      ).wait;
      if (!mounted) return;
      final read =
          revisionSheetOf(materials) ??
          materials
              .where((m) => MaterialKind.fromJson(m) == MaterialKind.note)
              .firstOrNull;
      final quizId = quizzes.firstOrNull?['id']?.toString();
      // Closed while loading: it is still mounted while sliding away.
      if (!(ModalRoute.of(context)?.isCurrent ?? false)) return;
      if (read == null && quizId == null) {
        _openChapter();
        return;
      }
      setState(() {
        _read = read;
        _quizId = quizId;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _failed = true;
        _loading = false;
      });
    }
  }

  void _openChapter() {
    final router = GoRouter.of(context);
    Navigator.of(context).pop();
    router.push('/chapter/${widget.trackSlug}/${widget.topicId}');
  }

  void _openRead(Map<String, dynamic> material) {
    final id = material['id'].toString();
    if (MaterialKind.fromJson(material) == MaterialKind.note) {
      context.push('/materials/$id');
      return;
    }
    openMaterial(
      context,
      ref,
      id: id,
      title: vmLocalized(
        material['title'],
        ml: ref.read(appStringsProvider).ml,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final read = _read;
    final quizId = _quizId;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(widget.title, style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 16),
            if (_loading)
              const VmSkeleton(height: 48, radius: 14)
            else if (_failed)
              Text(
                s.t(
                  'Could not load this chapter.',
                  'ഈ അധ്യായം ലോഡ് ചെയ്യാനായില്ല.',
                ),
              ),
            if (read != null)
              FilledButton.icon(
                onPressed: () => _openRead(read),
                icon: const Icon(CupertinoIcons.book),
                label: Text(s.t('1. Read', '1. വായിക്കുക')),
              ),
            if (quizId != null) ...[
              const SizedBox(height: 10),
              FilledButton.icon(
                onPressed: () => context.push('/quiz/$quizId'),
                icon: const Icon(CupertinoIcons.pencil),
                label: Text(s.t('2. Practise', '2. പരിശീലിക്കുക')),
              ),
            ],
            const SizedBox(height: 8),
            TextButton(
              onPressed: _openChapter,
              child: Text(s.t('Open full chapter', 'അധ്യായം മുഴുവൻ തുറക്കുക')),
            ),
          ],
        ),
      ),
    );
  }
}
