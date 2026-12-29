import 'dart:async';

import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/session/session_provider.dart';
import '../../data/material_access.dart';
import '../../data/material_access_repository.dart';
import '../../data/material_kind.dart';
import '../../../learn/data/learn_repository.dart';
import 'concept_map_screen.dart';
import 'image_viewer_screen.dart';
import 'interactive_screen.dart';
import 'pdf_viewer_screen.dart';
import 'video_player_screen.dart';
import '../../../../core/ui/toast.dart';

String labelForKind(MaterialKind kind, AppStrings s) => switch (kind) {
  MaterialKind.note => s.t('Notes', 'നോട്ടുകൾ'),
  MaterialKind.pdf => s.t('PDF', 'പിഡിഎഫ്'),
  MaterialKind.topicReview => s.t('Topic review', 'പാഠ സംഗ്രഹം'),
  MaterialKind.image => s.t('Image', 'ചിത്രം'),
  MaterialKind.video => s.t('Video', 'വീഡിയോ'),
  MaterialKind.interactive => s.t('Interactive', 'ഇന്ററാക്ടീവ്'),
  MaterialKind.conceptMap => s.t('Concept map', 'ആശയ ഭൂപടം'),
  MaterialKind.formulaSheet => s.t('Formula sheet', 'സൂത്രവാക്യ ഷീറ്റ്'),
  MaterialKind.questionPaper => s.t('Question paper', 'ചോദ്യപേപ്പർ'),
};

IconData iconForKind(MaterialKind kind) => switch (kind) {
  MaterialKind.note => CupertinoIcons.square_pencil,
  MaterialKind.pdf => CupertinoIcons.doc_richtext,
  MaterialKind.topicReview => CupertinoIcons.doc_chart,
  MaterialKind.image => CupertinoIcons.photo,
  MaterialKind.video => CupertinoIcons.play_circle,
  MaterialKind.interactive => CupertinoIcons.hand_draw,
  MaterialKind.conceptMap => CupertinoIcons.rectangle_3_offgrid,
  MaterialKind.formulaSheet => CupertinoIcons.function,
  MaterialKind.questionPaper => CupertinoIcons.doc_text,
};

typedef ChapterMaterialGroups = ({
  List<Map<String, dynamic>> notes,
  List<Map<String, dynamic>> videos,
  List<Map<String, dynamic>> resources,
});

/// Chapter tabs: Notes (notes + topic reviews), Videos, Resources (the rest).
ChapterMaterialGroups groupChapterMaterials(List<Map<String, dynamic>> items) {
  final notes = <Map<String, dynamic>>[];
  final videos = <Map<String, dynamic>>[];
  final resources = <Map<String, dynamic>>[];
  for (final m in items) {
    switch (MaterialKind.fromJson(m)) {
      case MaterialKind.note:
      case MaterialKind.topicReview:
      case MaterialKind.formulaSheet:
        notes.add(m);
      case MaterialKind.video:
        videos.add(m);
      default:
        resources.add(m);
    }
  }
  return (notes: notes, videos: videos, resources: resources);
}

/// Asks the server how to open a material and pushes the right viewer.
Future<void> openMaterial(
  BuildContext context,
  WidgetRef ref, {
  required String id,
  required String title,
}) async {
  final s = ref.read(appStringsProvider);
  final overlay = Overlay.of(context, rootOverlay: true);
  if (ref.read(sessionProvider).isDemo) {
    VmToast.showOn(
      overlay,
      s.t('Sign in to open files', 'ഫയലുകൾ തുറക്കാൻ സൈൻ ഇൻ ചെയ്യുക'),
      type: VmToastType.info,
    );
    return;
  }
  final MaterialAccess access;
  try {
    access = await ref.read(materialAccessRepositoryProvider).fetch(id);
  } on PremiumRequiredException {
    if (context.mounted) context.push('/premium');
    return;
  } catch (_) {
    VmToast.showOn(
      overlay,
      s.t(
        'Could not open this material. Check your connection.',
        'ഇത് തുറക്കാനായില്ല. കണക്ഷൻ പരിശോധിക്കുക.',
      ),
      type: VmToastType.error,
    );
    return;
  }
  if (!context.mounted) return;
  unawaited(
    ref
        .read(lastItemProvider.notifier)
        .remember(
          LastItem(
            kind: LastKind.material,
            id: id,
            title: title,
            subject: switch (access) {
              FileAccess(kind: final kind) => kind,
              EmbedAccess() => MaterialKind.interactive,
              MapAccess() => MaterialKind.conceptMap,
              TextAccess() => MaterialKind.note,
            }.apiName,
          ),
        ),
  );

  // Web has no in-app web view; open the activity in a new browser tab.
  if (kIsWeb && access is EmbedAccess) {
    await launchUrl(Uri.parse(access.url), webOnlyWindowName: '_blank');
    return;
  }

  final Widget? screen = switch (access) {
    FileAccess(kind: MaterialKind.video) => VideoPlayerScreen(
      access: access,
      title: title,
      refreshAccess: () async {
        final fresh = await ref
            .read(materialAccessRepositoryProvider)
            .fetch(id);
        if (fresh is FileAccess) return fresh;
        throw StateError('Material is no longer a video');
      },
    ),
    FileAccess(mimeType: final mime) when mime.startsWith('image/') =>
      ImageViewerScreen(access: access, title: title),
    FileAccess() => PdfViewerScreen(
      access: access,
      title: title,
      materialId: id,
    ),
    EmbedAccess(url: final url) => InteractiveScreen(url: url, title: title),
    MapAccess(map: final map) => ConceptMapScreen(map: map, title: title),
    TextAccess() => null,
  };
  if (screen == null) {
    context.push('/materials/$id');
    return;
  }
  Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen));
}
