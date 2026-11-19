import 'concept_map.dart';
import 'material_kind.dart';

/// How to open a material, from `GET /study-materials/:id/access`.
sealed class MaterialAccess {
  const MaterialAccess();

  factory MaterialAccess.fromJson(Map<String, dynamic> json) {
    switch (json['delivery']) {
      case 'file':
        return FileAccess(
          kind: MaterialKind.fromJson(json),
          url: json['url'].toString(),
          requiresAuth: json['requiresAuth'] == true,
          mimeType: (json['mimeType'] ?? '').toString(),
          fileName: json['fileName']?.toString(),
        );
      case 'embed':
        return EmbedAccess(json['url'].toString());
      case 'map':
        return MapAccess(
          ConceptMap.fromJson(
            Map<String, dynamic>.from(json['conceptMap'] as Map),
          ),
        );
      case 'text':
        final body = json['body'];
        return TextAccess({
          if (body is Map)
            for (final e in body.entries)
              if (e.value is String) e.key.toString(): e.value as String,
        });
      default:
        throw FormatException('Unknown delivery ${json['delivery']}');
    }
  }
}

class FileAccess extends MaterialAccess {
  const FileAccess({
    required this.kind,
    required this.url,
    required this.requiresAuth,
    required this.mimeType,
    required this.fileName,
  });

  final MaterialKind kind;

  /// Relative to the API base when [requiresAuth]; otherwise a signed URL.
  final String url;
  final bool requiresAuth;
  final String mimeType;
  final String? fileName;
}

class EmbedAccess extends MaterialAccess {
  const EmbedAccess(this.url);

  final String url;
}

class MapAccess extends MaterialAccess {
  const MapAccess(this.map);

  final ConceptMap map;
}

class TextAccess extends MaterialAccess {
  const TextAccess(this.body);

  final Map<String, String> body;
}
