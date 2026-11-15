import 'package:chewie/chewie.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:video_player/video_player.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/ui/async_state_view.dart';
import '../../data/material_access.dart';
import '../../data/material_access_repository.dart';

typedef VideoControllerFactory =
    VideoPlayerController Function(Uri uri, Map<String, String> headers);

VideoPlayerController _networkController(
  Uri uri,
  Map<String, String> headers,
) => VideoPlayerController.networkUrl(uri, httpHeaders: headers);

/// Streams a lesson video. The API serves Range requests, so seeking works.
class VideoPlayerScreen extends ConsumerStatefulWidget {
  const VideoPlayerScreen({
    super.key,
    required this.access,
    required this.title,
    this.controllerFactory,
  });

  final FileAccess access;
  final String title;

  /// Tests inject this; the app streams over the network.
  final VideoControllerFactory? controllerFactory;

  @override
  ConsumerState<VideoPlayerScreen> createState() => _VideoPlayerScreenState();
}

class _VideoPlayerScreenState extends ConsumerState<VideoPlayerScreen> {
  VideoPlayerController? _video;
  ChewieController? _chewie;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _disposeControllers() async {
    _chewie?.dispose();
    _chewie = null;
    final video = _video;
    _video = null;
    await video?.dispose();
  }

  Future<void> _load() async {
    final s = ref.read(appStringsProvider);
    setState(() {
      _loading = true;
      _error = null;
    });
    await _disposeControllers();
    try {
      final repo = ref.read(materialAccessRepositoryProvider);
      final video = (widget.controllerFactory ?? _networkController)(
        Uri.parse(repo.absoluteFileUrl(widget.access)),
        await repo.fileHeaders(widget.access),
      );
      _video = video;
      await video.initialize();
      if (!mounted) return;
      setState(() {
        _chewie = ChewieController(
          videoPlayerController: video,
          autoPlay: true,
          allowFullScreen: true,
          playbackSpeeds: const [0.75, 1, 1.25, 1.5, 2],
          deviceOrientationsAfterFullScreen: const [
            DeviceOrientation.portraitUp,
          ],
        );
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = s.t(
          'Could not play this video. Check your connection.',
          'ഈ വീഡിയോ പ്ലേ ചെയ്യാനായില്ല. കണക്ഷൻ പരിശോധിക്കുക.',
        );
        _loading = false;
      });
    }
  }

  @override
  void dispose() {
    _disposeControllers();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(title: Text(widget.title)),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        child: _chewie == null
            ? const SizedBox.shrink()
            : Center(
                child: AspectRatio(
                  aspectRatio: _video!.value.aspectRatio,
                  child: Chewie(controller: _chewie!),
                ),
              ),
      ),
    );
  }
}
