import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/study_material/data/material_kind.dart';
import 'package:sargow/features/study_material/presentation/viewers/material_opener.dart';

void main() {
  group('labelForKind', () {
    test('has English and Malayalam for every kind, all different', () {
      final en = AppStrings(ml: false);
      final ml = AppStrings(ml: true);
      final enLabels = MaterialKind.values.map((k) => labelForKind(k, en));
      final mlLabels = MaterialKind.values.map((k) => labelForKind(k, ml));
      expect(enLabels.every((l) => l.trim().isNotEmpty), isTrue);
      expect(mlLabels.every((l) => l.trim().isNotEmpty), isTrue);
      expect(enLabels.toSet().length, MaterialKind.values.length);
      expect(mlLabels.toSet().length, MaterialKind.values.length);
      expect(labelForKind(MaterialKind.video, en), 'Video');
      expect(labelForKind(MaterialKind.video, ml), 'വീഡിയോ');
    });
  });

  group('groupChapterMaterials', () {
    test('sorts materials into Notes, Videos and Resources', () {
      final groups = groupChapterMaterials([
        {'id': 'n', 'kind': 'NOTE'},
        {'id': 'r', 'kind': 'TOPIC_REVIEW'},
        {'id': 'v', 'kind': 'VIDEO'},
        {'id': 'p', 'kind': 'PDF'},
        {'id': 'i', 'kind': 'IMAGE'},
        {'id': 'x', 'kind': 'INTERACTIVE'},
        {'id': 'c', 'kind': 'CONCEPT_MAP'},
        {'id': 'old', 'materialType': 'NOTES'},
      ]);
      expect(groups.notes.map((m) => m['id']), ['n', 'r', 'old']);
      expect(groups.videos.map((m) => m['id']), ['v']);
      expect(groups.resources.map((m) => m['id']), ['p', 'i', 'x', 'c']);
    });
  });
}
