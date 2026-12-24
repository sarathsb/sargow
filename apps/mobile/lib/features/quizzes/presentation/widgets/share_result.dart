import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/ui/toast.dart';

import '../../../../core/ui/loading.dart';
/// Wraps [child] and adds a button that shares it as a picture. The picture is
/// only what [child] draws: pass nothing that names the learner (many are
/// children).
class ShareResult extends ConsumerStatefulWidget {
  const ShareResult({super.key, required this.child});
  final Widget child;

  @override
  ConsumerState<ShareResult> createState() => _ShareResultState();
}

class _ShareResultState extends ConsumerState<ShareResult> {
  final _boundary = GlobalKey();
  bool _busy = false;

  Future<void> _share() async {
    setState(() => _busy = true);
    try {
      final render =
          _boundary.currentContext!.findRenderObject()!
              as RenderRepaintBoundary;
      final image = await render.toImage(pixelRatio: 3);
      final png = await image.toByteData(format: ui.ImageByteFormat.png);
      image.dispose();
      await SharePlus.instance.share(
        ShareParams(
          files: [
            XFile.fromData(png!.buffer.asUint8List(), mimeType: 'image/png'),
          ],
          fileNameOverrides: const ['sargow-result.png'],
          text: 'Sargow',
        ),
      );
    } catch (_) {
      if (mounted) {
        VmToast.show(
          context,
          ref
              .read(appStringsProvider)
              .t('Could not share the result.', 'പങ്കുവെക്കാനായില്ല.'),
          type: VmToastType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        RepaintBoundary(key: _boundary, child: widget.child),
        TextButton.icon(
          onPressed: _busy ? null : _share,
          icon: const Icon(CupertinoIcons.share),
          label: VmBusy(busy: _busy, child: Text(
            ref.watch(appStringsProvider).t('Share result', 'ഫലം പങ്കുവെക്കൂ'),
          )),
        ),
      ],
    );
  }
}
