import 'package:chewie/chewie.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:video_player/video_player.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/ui/async_state_view.dart';
import '../../../settings/data_settings.dart';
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
    this.refreshAccess,
  });

  final FileAccess access;
  final String title;

  /// Tests inject this; the app streams over the network.
  final VideoControllerFactory? controllerFactory;

  /// Gets a fresh link from the server. Signed URLs and the login token both
  /// expire (about 15 minutes), so Retry must not reuse the first link.
  final Future<FileAccess> Function()? refreshAccess;

  @override
  ConsumerState<VideoPlayerScreen> createState() => _VideoPlayerScreenState();
}

class _VideoPlayerScreenState extends ConsumerState<VideoPlayerScreen> {
  VideoPlayerController? _video;
  ChewieController? _chewie;
  bool _loading = true;
  String? _error;
  late FileAccess _access = widget.access;
  Duration _resumeAt = Duration.zero;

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
    if (video != null && video.value.position > Duration.zero) {
      _resumeAt = video.value.position;
    }
    video?.removeListener(_watchForErrors);
    await video?.dispose();
  }

  /// A failed request mid-playback (e.g. an expired link on seek).
  void _watchForErrors() {
    final video = _video;
    if (video == null || !video.value.hasError || _error != null) return;
    _showError();
  }

  void _showError() {
    if (!mounted) return;
    final s = ref.read(appStringsProvider);
    setState(() {
      _error = s.t(
        'Could not play this video. Check your connection.',
        'ഈ വീഡിയോ പ്ലേ ചെയ്യാനായില്ല. കണക്ഷൻ പരിശോധിക്കുക.',
      );
      _loading = false;
    });
  }

  Future<void> _load({bool refresh = false}) async {
    setState(() {
      _loading = true;
      _error = null;
    });
    await _disposeControllers();
    try {
      final repo = ref.read(materialAccessRepositoryProvider);
      if (refresh && widget.refreshAccess != null) {
        _access = await widget.refreshAccess!();
      }
      final video = (widget.controllerFactory ?? _networkController)(
        Uri.parse(repo.absoluteFileUrl(_access)),
        await repo.fileHeaders(_access),
      );
      _video = video;
      await video.initialize();
      if (_resumeAt > Duration.zero) await video.seekTo(_resumeAt);
      video.addListener(_watchForErrors);
      if (!mounted) return;
      setState(() {
        _chewie = ChewieController(
          videoPlayerController: video,
          autoPlay: !ref.read(dataSettingsProvider).dataSaver,
          allowFullScreen: true,
          playbackSpeeds: const [0.75, 1, 1.25, 1.5, 2],
          deviceOrientationsAfterFullScreen: const [
            DeviceOrientation.portraitUp,
          ],
        );
        _loading = false;
      });
    } catch (_) {
      _showError();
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
        onRetry: () => _load(refresh: true),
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
