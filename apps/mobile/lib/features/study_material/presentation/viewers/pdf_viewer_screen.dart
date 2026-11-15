import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';
import 'package:pdfrx/pdfrx.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/ui/async_state_view.dart';
import '../../data/material_access.dart';
import '../../data/material_access_repository.dart';
import '../../data/material_kind.dart';

typedef PdfDownloader =
    Future<File> Function(String url, Map<String, String> headers);

/// Downloads into the temp folder. Signed storage URLs are cached by path
/// (the object key is new for every upload); API-served files (dev) are
/// always downloaded again because their URL stays the same across versions.
Future<File> downloadPdfToCache(String url, Map<String, String> headers) async {
  final dir = Directory('${(await getTemporaryDirectory()).path}/materials');
  await dir.create(recursive: true);
  final key = sha1.convert(utf8.encode(Uri.parse(url).path)).toString();
  final file = File('${dir.path}/$key.pdf');
  final cacheable = headers.isEmpty;
  if (cacheable && await file.exists() && await file.length() > 0) {
    return file;
  }
  final partial = File('${file.path}.part');
  await Dio().download(
    url,
    partial.path,
    options: Options(headers: headers),
  );
  return partial.rename(file.path);
}

class PdfViewerScreen extends ConsumerStatefulWidget {
  const PdfViewerScreen({
    super.key,
    required this.access,
    required this.title,
    this.download,
  });

  final FileAccess access;
  final String title;

  /// Tests inject this; the app uses [downloadPdfToCache].
  final PdfDownloader? download;

  @override
  ConsumerState<PdfViewerScreen> createState() => _PdfViewerScreenState();
}

class _PdfViewerScreenState extends ConsumerState<PdfViewerScreen> {
  File? _file;
  bool _loading = true;
  String? _error;

  bool get _canShare =>
      widget.access.kind == MaterialKind.pdf ||
      widget.access.kind == MaterialKind.topicReview;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final s = ref.read(appStringsProvider);
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final repo = ref.read(materialAccessRepositoryProvider);
      final file = await (widget.download ?? downloadPdfToCache)(
        repo.absoluteFileUrl(widget.access),
        await repo.fileHeaders(widget.access),
      );
      if (!mounted) return;
      setState(() {
        _file = file;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = s.t(
          'Could not download this PDF. Check your connection.',
          'ഈ PDF ഡൗൺലോഡ് ചെയ്യാനായില്ല. കണക്ഷൻ പരിശോധിക്കുക.',
        );
        _loading = false;
      });
    }
  }

  Future<void> _share() async {
    final file = _file;
    if (file == null) return;
    await SharePlus.instance.share(
      ShareParams(
        files: [XFile(file.path, mimeType: 'application/pdf')],
        fileNameOverrides: [widget.access.fileName ?? '${widget.title}.pdf'],
        title: widget.title,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.title),
        actions: [
          if (_canShare)
            IconButton(
              tooltip: s.t('Save or share', 'സേവ് / ഷെയർ ചെയ്യുക'),
              onPressed: _file == null ? null : _share,
              icon: const Icon(Icons.share_outlined),
            ),
        ],
      ),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        child: _file == null
            ? const SizedBox.shrink()
            : PdfViewer.file(_file!.path),
      ),
    );
  }
}
