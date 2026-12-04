import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';
import 'package:image_picker/image_picker.dart';

/// Reads printed English text from a photo, on the phone.
abstract class PhotoReader {
  bool get available;

  /// Null when cancelled, empty when nothing is readable. Throws when the
  /// camera or gallery cannot be opened.
  Future<String?> read({required bool camera});
}

class _PhonePhotoReader implements PhotoReader {
  @override
  bool get available =>
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS);

  @override
  Future<String?> read({required bool camera}) async {
    final photo = await ImagePicker().pickImage(
      source: camera ? ImageSource.camera : ImageSource.gallery,
      maxWidth: 1600,
      maxHeight: 1600,
    );
    if (photo == null) return null;
    final recognizer = TextRecognizer(script: TextRecognitionScript.latin);
    try {
      final found =
          await recognizer.processImage(InputImage.fromFilePath(photo.path));
      return found.text.trim();
    } finally {
      await recognizer.close();
      // The picker's copy only; the learner's own photo is not touched.
      try {
        await File(photo.path).delete();
      } on FileSystemException {
        // Already gone.
      }
    }
  }
}

final photoReaderProvider = Provider<PhotoReader>((ref) => _PhonePhotoReader());
