import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/network/api_client.dart';
import 'package:sargow/features/study_material/data/material_access.dart';
import 'package:sargow/features/study_material/data/material_access_repository.dart';
import 'package:sargow/features/study_material/data/material_kind.dart';
import 'package:sargow/features/study_material/presentation/viewers/image_viewer_screen.dart';
import 'package:sargow/features/study_material/presentation/viewers/pdf_viewer_screen.dart';
import 'package:sargow/features/study_material/presentation/viewers/video_player_screen.dart';
import 'package:video_player/video_player.dart';

// 1x1 transparent PNG.
final _png = Uint8List.fromList(const [
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0,
  0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120,
  156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68,
  174, 66, 96, 130,
]);

Widget host(Widget child) {
  return ProviderScope(
    overrides: [
      materialAccessRepositoryProvider.overrideWithValue(
        MaterialAccessRepository(
          api: ApiClient(Dio()),
          readToken: () async => 'tok',
          baseUrl: 'http://api.test/api/v1',
        ),
      ),
    ],
    child: MaterialApp(home: child),
  );
}

FileAccess access(MaterialKind kind, String mime) => FileAccess(
  kind: kind,
  url: '/study-materials/m1/file',
  requiresAuth: true,
  mimeType: mime,
  fileName: 'notes.pdf',
);

void main() {
  videoTests();

  testWidgets('image viewer zooms with an InteractiveViewer and sends auth', (
    tester,
  ) async {
    String? seenUrl;
    Map<String, String>? seenHeaders;
    await tester.pumpWidget(
      host(
        ImageViewerScreen(
          access: access(MaterialKind.image, 'image/png'),
          title: 'Diagram',
          imageProviderFactory: (url, headers) {
            seenUrl = url;
            seenHeaders = headers;
            return MemoryImage(_png);
          },
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byType(InteractiveViewer), findsOneWidget);
    expect(seenUrl, 'http://api.test/api/v1/study-materials/m1/file');
    expect(seenHeaders, {'Authorization': 'Bearer tok'});
  });

  testWidgets('pdf viewer shows an error with Retry when the download fails', (
    tester,
  ) async {
    var calls = 0;
    await tester.pumpWidget(
      host(
        PdfViewerScreen(
          access: access(MaterialKind.pdf, 'application/pdf'),
          title: 'Notes',
          download: (url, headers) async {
            calls++;
            throw const SocketException('offline');
          },
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Retry'), findsOneWidget);
    expect(calls, 1);
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(calls, 2);
  });

  testWidgets('pdf viewer on web streams the URL and skips the download', (
    tester,
  ) async {
    var calls = 0;
    await tester.pumpWidget(
      host(
        PdfViewerScreen(
          access: access(MaterialKind.pdf, 'application/pdf'),
          title: 'Notes',
          streamFromUrl: true,
          download: (url, headers) async {
            calls++;
            throw const SocketException('offline');
          },
        ),
      ),
    );
    await tester.pump();
    await tester.pump();
    expect(calls, 0);
    expect(find.text('Retry'), findsNothing);
    expect(find.byIcon(CupertinoIcons.share), findsNothing);
  });

  testWidgets('pdf viewer offers share for topic reviews', (tester) async {
    await tester.pumpWidget(
      host(
        PdfViewerScreen(
          access: access(MaterialKind.topicReview, 'application/pdf'),
          title: 'Review',
          download: (url, headers) async => throw const SocketException('x'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byIcon(CupertinoIcons.share), findsOneWidget);
  });
}

class _FailingController extends VideoPlayerController {
  _FailingController() : super.networkUrl(Uri.parse('http://x/v.mp4'));

  @override
  Future<void> initialize() async => throw Exception('no codec');
}

void videoTests() {
  testWidgets('video retry asks the server for a fresh link', (tester) async {
    final seen = <String>[];
    var refreshes = 0;
    await tester.pumpWidget(
      host(
        VideoPlayerScreen(
          access: access(MaterialKind.video, 'video/mp4'),
          title: 'Laws of motion',
          refreshAccess: () async {
            refreshes++;
            return const FileAccess(
              kind: MaterialKind.video,
              url: 'https://s3.example/fresh.mp4',
              requiresAuth: false,
              mimeType: 'video/mp4',
              fileName: null,
            );
          },
          controllerFactory: (uri, headers) {
            seen.add(uri.toString());
            return _FailingController();
          },
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(refreshes, 0);
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(refreshes, 1);
    expect(seen.last, 'https://s3.example/fresh.mp4');
  });

  testWidgets('video player shows the error state when it cannot start', (
    tester,
  ) async {
    Uri? seenUri;
    Map<String, String>? seenHeaders;
    await tester.pumpWidget(
      host(
        VideoPlayerScreen(
          access: access(MaterialKind.video, 'video/mp4'),
          title: 'Laws of motion',
          controllerFactory: (uri, headers) {
            seenUri = uri;
            seenHeaders = headers;
            return _FailingController();
          },
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Retry'), findsOneWidget);
    expect(
      seenUri.toString(),
      'http://api.test/api/v1/study-materials/m1/file',
    );
    expect(seenHeaders, {'Authorization': 'Bearer tok'});
  });
}
