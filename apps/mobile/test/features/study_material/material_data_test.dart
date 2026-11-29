import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/network/api_client.dart';
import 'package:sargow/features/study_material/data/material_access.dart';
import 'package:sargow/features/study_material/data/material_access_repository.dart';
import 'package:sargow/features/study_material/data/material_kind.dart';

void main() {
  group('MaterialKind.fromJson', () {
    test('reads kind first', () {
      expect(MaterialKind.fromJson({'kind': 'VIDEO'}), MaterialKind.video);
      expect(
        MaterialKind.fromJson({'kind': 'TOPIC_REVIEW', 'materialType': 'NOTES'}),
        MaterialKind.topicReview,
      );
      expect(
        MaterialKind.fromJson({'kind': 'CONCEPT_MAP'}),
        MaterialKind.conceptMap,
      );
    });

    test('falls back to the legacy materialType', () {
      expect(MaterialKind.fromJson({'materialType': 'NOTES'}), MaterialKind.note);
      expect(MaterialKind.fromJson({'materialType': 'text'}), MaterialKind.note);
      expect(MaterialKind.fromJson({'materialType': 'image'}), MaterialKind.image);
      expect(MaterialKind.fromJson({'materialType': 'junk'}), MaterialKind.pdf);
      expect(MaterialKind.fromJson({}), MaterialKind.pdf);
    });
  });

  group('MaterialAccess.fromJson', () {
    test('file', () {
      final a = MaterialAccess.fromJson({
        'kind': 'PDF',
        'delivery': 'file',
        'url': '/study-materials/x/file',
        'requiresAuth': true,
        'mimeType': 'application/pdf',
        'fileName': 'a.pdf',
      });
      expect(a, isA<FileAccess>());
      final f = a as FileAccess;
      expect(f.kind, MaterialKind.pdf);
      expect(f.requiresAuth, isTrue);
      expect(f.fileName, 'a.pdf');
    });

    test('embed, map and text', () {
      expect(
        MaterialAccess.fromJson({'delivery': 'embed', 'url': 'https://x'}),
        isA<EmbedAccess>(),
      );
      final map = MaterialAccess.fromJson({
        'delivery': 'map',
        'conceptMap': {
          'nodes': [
            {'id': 'a', 'label': {'en': 'A'}},
          ],
          'edges': [],
        },
      });
      expect((map as MapAccess).map.nodes.single.id, 'a');
      final text = MaterialAccess.fromJson({
        'delivery': 'text',
        'body': {'en': 'Hi', 'ml': 'ഹായ്'},
      });
      expect((text as TextAccess).body['ml'], 'ഹായ്');
    });

    test('unknown delivery throws a FormatException', () {
      expect(
        () => MaterialAccess.fromJson({'delivery': 'teleport'}),
        throwsFormatException,
      );
    });
  });

  group('MaterialAccessRepository', () {
    FileAccess file({required String url, required bool auth}) => FileAccess(
          kind: MaterialKind.pdf,
          url: url,
          requiresAuth: auth,
          mimeType: 'application/pdf',
          fileName: null,
        );

    MaterialAccessRepository repo({String? token}) => MaterialAccessRepository(
          api: ApiClient(Dio()),
          baseUrl: 'http://10.0.2.2:3000/api/v1/',
          readToken: () async => token,
        );

    test('joins relative URLs onto the API base without a double slash', () {
      expect(
        repo().absoluteFileUrl(file(url: '/study-materials/x/file', auth: true)),
        'http://10.0.2.2:3000/api/v1/study-materials/x/file',
      );
    });

    test('keeps absolute signed URLs as they are', () {
      expect(
        repo().absoluteFileUrl(
          file(url: 'https://s3.example/k?sig=1', auth: false),
        ),
        'https://s3.example/k?sig=1',
      );
    });

    test('sends the token only when the file needs auth', () async {
      final r = repo(token: 'tok');
      expect(
        await r.fileHeaders(file(url: '/f', auth: true)),
        {'Authorization': 'Bearer tok'},
      );
      expect(await r.fileHeaders(file(url: 'https://s3/x', auth: false)), isEmpty);
    });

    test('no token means no header', () async {
      expect(await repo().fileHeaders(file(url: '/f', auth: true)), isEmpty);
    });
  });
}
