import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/ui/async_state_view.dart';
import '../../data/material_access.dart';
import '../../data/material_access_repository.dart';

typedef ImageProviderFactory =
    ImageProvider Function(String url, Map<String, String> headers);

/// Pinch-to-zoom image (diagrams, maps, concept map images).
class ImageViewerScreen extends ConsumerStatefulWidget {
  const ImageViewerScreen({
    super.key,
    required this.access,
    required this.title,
    this.imageProviderFactory,
  });

  final FileAccess access;
  final String title;

  /// Tests inject this; the app uses [NetworkImage] with the auth headers.
  final ImageProviderFactory? imageProviderFactory;

  @override
  ConsumerState<ImageViewerScreen> createState() => _ImageViewerScreenState();
}

class _ImageViewerScreenState extends ConsumerState<ImageViewerScreen> {
  ImageProvider? _image;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final repo = ref.read(materialAccessRepositoryProvider);
    final url = repo.absoluteFileUrl(widget.access);
    final headers = await repo.fileHeaders(widget.access);
    if (!mounted) return;
    setState(() {
      _error = null;
      _image =
          widget.imageProviderFactory?.call(url, headers) ??
          NetworkImage(url, headers: headers);
    });
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(title: Text(widget.title)),
      body: AsyncStateView(
        loading: _image == null && _error == null,
        error: _error,
        onRetry: _load,
        child: InteractiveViewer(
          minScale: 1,
          maxScale: 5,
          child: Center(
            child: _image == null
                ? const SizedBox.shrink()
                : Image(
                    image: _image!,
                    fit: BoxFit.contain,
                    errorBuilder: (context, error, stack) => Text(
                      s.t(
                        'Could not load this image.',
                        'ഈ ചിത്രം ലോഡ് ചെയ്യാനായില്ല.',
                      ),
                      style: const TextStyle(color: Colors.white70),
                    ),
                  ),
          ),
        ),
      ),
    );
  }
}
