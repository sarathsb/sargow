import 'dart:io';

import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/theme/app_theme.dart';
import '../../core/ui/async_state_view.dart';
import '../../core/ui/toast.dart';
import '../../core/ui/vm_widgets.dart';
import '../quizzes/application/quiz_session_notifier.dart';
import '../quizzes/data/quiz_models.dart';
import '../quizzes/data/quiz_repository.dart';
import '../study_material/presentation/viewers/pdf_viewer_screen.dart';
import 'offline_store.dart';
import 'offline_sync.dart';
import 'saved_notes.dart';

/// Downloads a quiz to play offline. Sends any finished offline quizzes
/// first. Returns the message to show.
Future<String> downloadQuizForOffline(WidgetRef ref, String quizId) async {
  final s = ref.read(appStringsProvider);
  await ref.read(offlineSyncProvider).syncAll();
  try {
    final raw = await ref.read(offlineQuizApiProvider).download(quizId);
    await ref
        .read(offlineStoreProvider)
        .savePack(OfflinePack.fromServer(raw, DateTime.now()));
    return s.t(
      'Saved. Play it from Downloads, even without internet.',
      'സേവ് ചെയ്തു. ഇന്റർനെറ്റില്ലാതെയും ഡൗൺലോഡുകളിൽ നിന്ന് കളിക്കാം.',
    );
  } on OfflineApiException catch (e) {
    if (e.status == null) {
      throw OfflineApiException(
        s.t(
          'You are offline. Connect once to download.',
          'നിങ്ങൾ ഓഫ്‌ലൈനാണ്. ഡൗൺലോഡ് ചെയ്യാൻ ഒരിക്കൽ കണക്റ്റ് ചെയ്യുക.',
        ),
      );
    }
    rethrow;
  }
}

/// Quizzes and PDFs kept on this phone, and offline answers waiting to sync.
class DownloadsScreen extends ConsumerStatefulWidget {
  const DownloadsScreen({super.key});

  @override
  ConsumerState<DownloadsScreen> createState() => _DownloadsScreenState();
}

class _DownloadsScreenState extends ConsumerState<DownloadsScreen> {
  List<OfflinePack>? _packs;
  List<PendingSync> _queue = const [];
  List<OfflinePdf> _pdfs = const [];
  List<OfflineScored> _scored = const [];
  int _notes = 0;
  bool _syncing = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(() async {
      await _reload();
      await _sync(quiet: true);
    });
  }

  OfflineStore get _store => ref.read(offlineStoreProvider);

  Future<void> _reload() async {
    await _store.prune(DateTime.now());
    final packs = await _store.packs();
    final queue = await _store.queue();
    final pdfs = await _store.pdfs();
    final scored = await _store.scored();
    final notes = (await SavedNotes.load()).length;
    if (!mounted) return;
    setState(() {
      _scored = scored;
      _packs = packs;
      _queue = queue;
      _pdfs = pdfs;
      _notes = notes;
    });
  }

  Future<void> _sync({bool quiet = false}) async {
    if (_syncing) return;
    final s = ref.read(appStringsProvider);
    setState(() => _syncing = true);
    final report = await ref.read(offlineSyncProvider).syncAll();
    if (!mounted) return;
    setState(() => _syncing = false);
    await _reload();
    if (!mounted || quiet) return;
    VmToast.show(
      context,
      report.waiting > 0
          ? s.t(
              'Still offline. Answers stay saved on this phone.',
              'ഇപ്പോഴും ഓഫ്‌ലൈനാണ്. ഉത്തരങ്ങൾ ഫോണിൽ സുരക്ഷിതം.',
            )
          : s.t('Up to date.', 'എല്ലാം അയച്ചു.'),
    );
  }

  Future<void> _openResult(OfflineScored r) async {
    final s = ref.read(appStringsProvider);
    try {
      final result = await ref
          .read(quizRepositoryProvider)
          .fetchReview(quizId: r.quizId, attemptId: r.attemptId);
      if (!mounted) return;
      ref
          .read(quizSessionProvider.notifier)
          .showSyncedResult(QuizSummary(id: r.quizId, title: r.title), result);
      await context.push('/quiz/${r.quizId}/result');
    } catch (_) {
      if (!mounted) return;
      VmToast.show(
        context,
        s.t(
          'Connect to the internet to see the answers.',
          'ഉത്തരങ്ങൾ കാണാൻ ഇന്റർനെറ്റിൽ കണക്റ്റ് ചെയ്യുക.',
        ),
        type: VmToastType.error,
      );
    }
  }

  String _marks(OfflineScored r) {
    String n(double? v) => v == null
        ? '0'
        : (v == v.roundToDouble()
              ? v.toInt().toString()
              : v.toStringAsFixed(2));
    return r.maxScore == null ? n(r.score) : '${n(r.score)} / ${n(r.maxScore)}';
  }

  String _date(DateTime d) => DateFormat('d MMM').format(d.toLocal());

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final packs = _packs;
    final empty =
        packs != null &&
        packs.isEmpty &&
        _queue.isEmpty &&
        _pdfs.isEmpty &&
        _scored.isEmpty &&
        _notes == 0;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Downloads', 'ഡൗൺലോഡുകൾ'))),
      body: AsyncStateView(
        loading: packs == null,
        isEmpty: empty,
        emptyTitle: s.t('Nothing downloaded', 'ഒന്നും ഡൗൺലോഡ് ചെയ്തിട്ടില്ല'),
        emptyMessage: s.t(
          'Open a chapter quiz or a PDF and choose Save for offline.',
          'ഒരു ചാപ്റ്റർ ക്വിസോ PDF-ഓ തുറന്ന് ഓഫ്‌ലൈനായി സേവ് ചെയ്യുക.',
        ),
        child: RefreshIndicator(
          onRefresh: _sync,
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (_queue.isNotEmpty || _scored.isNotEmpty) ...[
                _header(
                  s.t('Offline answers', 'ഓഫ്‌ലൈൻ ഉത്തരങ്ങൾ'),
                  trailing: TextButton.icon(
                    key: const ValueKey('offline-sync-now'),
                    onPressed: _syncing || _queue.isEmpty ? null : _sync,
                    icon: const Icon(CupertinoIcons.arrow_2_circlepath),
                    label: Text(s.t('Sync now', 'ഇപ്പോൾ അയയ്ക്കുക')),
                  ),
                ),
                for (final r in _scored)
                  _tile(
                    key: ValueKey('scored-${r.packId}'),
                    icon: CupertinoIcons.checkmark_seal_fill,
                    tint: VmColors.success,
                    title: r.title,
                    subtitle: s.t(
                      'Marked: ${_marks(r)}. Tap to see the answers.',
                      'മാർക്ക്: ${_marks(r)}. ഉത്തരങ്ങൾ കാണാൻ തൊടുക.',
                    ),
                    onTap: () => _openResult(r),
                    onRemove: () async {
                      await _store.removeScored(r.packId);
                      await _reload();
                    },
                  ),
                for (final q in _queue)
                  _tile(
                    key: ValueKey('queued-${q.packId}'),
                    icon: q.error == null
                        ? CupertinoIcons.cloud_upload
                        : CupertinoIcons.exclamationmark_triangle,
                    tint: q.error == null ? VmColors.brand : VmColors.danger,
                    title: q.title,
                    subtitle:
                        q.error ??
                        s.t(
                          '${q.answers.length} answers, finished ${_date(q.finishedAt)}. Marked when online.',
                          '${q.answers.length} ഉത്തരങ്ങൾ, ${_date(q.finishedAt)}. ഓൺലൈനാകുമ്പോൾ മാർക്ക്.',
                        ),
                    onRemove: q.error == null
                        ? null
                        : () async {
                            await _store.removeQueued(q.packId);
                            await _reload();
                          },
                  ),
                const SizedBox(height: 16),
              ],
              if (packs != null && packs.isNotEmpty) ...[
                _header(s.t('Quizzes', 'ക്വിസുകൾ')),
                for (final p in packs)
                  _tile(
                    key: ValueKey('pack-${p.packId}'),
                    icon: CupertinoIcons.question_circle,
                    title: p.title,
                    subtitle: s.t(
                      '${p.questions.length} questions · until ${_date(p.expiresAt)}',
                      '${p.questions.length} ചോദ്യങ്ങൾ · ${_date(p.expiresAt)} വരെ',
                    ),
                    onTap: () async {
                      await context.push('/downloads/quiz/${p.packId}');
                      await _reload();
                    },
                    onRemove: () async {
                      await _store.removePack(p.packId);
                      await _reload();
                    },
                  ),
                const SizedBox(height: 16),
              ],
              if (_pdfs.isNotEmpty) ...[
                _header(s.t('PDFs', 'PDF-കൾ')),
                for (final p in _pdfs)
                  _tile(
                    key: ValueKey('pdf-${p.materialId}'),
                    icon: CupertinoIcons.doc_richtext,
                    title: p.title,
                    subtitle: p.premium
                        ? s.t(
                            'Premium · until ${_date(p.savedAt.add(const Duration(days: OfflineStore.premiumPdfDays)))}',
                            'പ്രീമിയം · ${_date(p.savedAt.add(const Duration(days: OfflineStore.premiumPdfDays)))} വരെ',
                          )
                        : s.t(
                            'Saved ${_date(p.savedAt)}',
                            '${_date(p.savedAt)}-ന് സേവ് ചെയ്തു',
                          ),
                    onTap: () => _openPdf(p),
                    onRemove: () async {
                      await _store.removePdf(p.materialId);
                      await _reload();
                    },
                  ),
                const SizedBox(height: 16),
              ],
              if (_notes > 0) ...[
                _header(s.t('Notes', 'നോട്ടുകൾ')),
                _tile(
                  icon: CupertinoIcons.doc_text,
                  title: s.t('Saved notes', 'സേവ് ചെയ്ത നോട്ടുകൾ'),
                  subtitle: s.t('$_notes notes', '$_notes നോട്ടുകൾ'),
                  onTap: () => context.push('/saved-notes'),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _openPdf(OfflinePdf p) async {
    final file = await _store.pdfFile(p.materialId);
    if (!mounted) return;
    if (!await file.exists()) {
      await _store.removePdf(p.materialId);
      await _reload();
      return;
    }
    if (!mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) =>
            PdfViewerScreen.local(file: File(file.path), title: p.title),
      ),
    );
  }

  Widget _header(String text, {Widget? trailing}) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Row(
      children: [
        Expanded(
          child: Text(text, style: Theme.of(context).textTheme.titleSmall),
        ),
        ?trailing,
      ],
    ),
  );

  Widget _tile({
    Key? key,
    required IconData icon,
    required String title,
    required String subtitle,
    Color? tint,
    VoidCallback? onTap,
    VoidCallback? onRemove,
  }) {
    final s = ref.read(appStringsProvider);
    return Padding(
      key: key,
      padding: const EdgeInsets.only(bottom: 8),
      child: VmCard(
        padding: EdgeInsets.zero,
        child: ListTile(
          leading: Icon(icon, color: tint ?? VmColors.brand),
          title: Text(title),
          subtitle: Text(subtitle),
          onTap: onTap,
          trailing: onRemove == null
              ? null
              : IconButton(
                  tooltip: s.t('Remove', 'നീക്കുക'),
                  icon: const Icon(CupertinoIcons.trash),
                  onPressed: onRemove,
                ),
        ),
      ),
    );
  }
}
