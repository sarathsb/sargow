import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/org/org_context.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../data/homework_api.dart';
import 'homework_widgets.dart';

/// A student's homework from their institute: what is due, what is handed
/// in and what the teacher has marked.
class HomeworkListScreen extends ConsumerStatefulWidget {
  const HomeworkListScreen({super.key});

  @override
  ConsumerState<HomeworkListScreen> createState() => _HomeworkListScreenState();
}

class _HomeworkListScreenState extends ConsumerState<HomeworkListScreen> {
  List<Homework>? _items;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  String? get _orgId {
    final id = ref.read(activeOrganizationIdProvider);
    return id == null || id == 'demo-org' ? null : id;
  }

  Future<void> _load() async {
    final s = ref.read(appStringsProvider);
    final orgId = _orgId;
    if (orgId == null) {
      setState(() {
        _items = const [];
        _error = null;
      });
      return;
    }
    setState(() => _error = null);
    try {
      final items = await ref.read(homeworkApiProvider).list(orgId);
      if (!mounted) return;
      setState(() => _items = items);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = s.t(
          'Could not load your homework.',
          'ഹോംവർക്ക് ലോഡ് ചെയ്യാനായില്ല.',
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final items = _items;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Homework', 'ഹോംവർക്ക്'))),
      body: AsyncStateView(
        loading: items == null && _error == null,
        error: _error,
        onRetry: _load,
        isEmpty: items != null && items.isEmpty,
        emptyTitle: s.t('No homework', 'ഹോംവർക്ക് ഇല്ല'),
        emptyMessage: s.t(
          'Homework from your teachers shows up here.',
          'അധ്യാപകർ നൽകുന്ന ഹോംവർക്ക് ഇവിടെ കാണാം.',
        ),
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: items?.length ?? 0,
            separatorBuilder: (_, _) => const SizedBox(height: 10),
            itemBuilder: (context, i) => _row(s, items![i]),
          ),
        ),
      ),
    );
  }

  Widget _row(AppStrings s, Homework h) {
    final mine = h.own;
    final marked = mine?.marked ?? false;
    return Material(
      color: VmColors.card,
      borderRadius: BorderRadius.circular(16),
      child: ListTile(
        key: ValueKey('homework-${h.id}'),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: VmColors.line),
        ),
        leading: Icon(
          h.isWritten ? CupertinoIcons.pencil_outline : CupertinoIcons.doc_text,
          color: VmColors.brand,
        ),
        title: Text(
          h.title,
          style: const TextStyle(fontWeight: FontWeight.w600),
        ),
        subtitle: Text(
          [
            if (h.batchName != null) h.batchName!,
            homeworkDue(s, h.dueAt),
          ].where((t) => t.isNotEmpty).join(' · '),
        ),
        trailing: Text(
          homeworkStatusLabel(s, h),
          style: TextStyle(
            fontWeight: FontWeight.w600,
            color: marked ? VmColors.success : VmColors.inkSoft,
          ),
        ),
        onTap: () async {
          final orgId = _orgId;
          if (orgId == null) return;
          await context.push('/institute/homework/$orgId/${h.id}');
          if (mounted) _load();
        },
      ),
    );
  }
}
