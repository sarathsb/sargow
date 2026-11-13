// Renders the Sargow mark (lib/core/ui/brand_mark.dart) into the source PNGs
// that flutter_launcher_icons turns into Android, iOS and web icons.
//
//   flutter test tool/generate_icons_test.dart
//   dart run flutter_launcher_icons
//
// Lives in tool/ so the normal `flutter test` run skips it.
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/theme/app_theme.dart';
import 'package:sargow/core/ui/brand_mark.dart';

const _size = 1024.0;

Future<void> _write(String path, void Function(Canvas canvas) draw) async {
  final recorder = ui.PictureRecorder();
  draw(Canvas(recorder));
  final image = await recorder.endRecording().toImage(_size.toInt(), _size.toInt());
  final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
  final file = File(path)..createSync(recursive: true);
  file.writeAsBytesSync(bytes!.buffer.asUint8List());
}

void _mark(Canvas canvas, double scale) {
  final side = _size * scale;
  final offset = (_size - side) / 2;
  canvas.save();
  canvas.translate(offset, offset + side * 0.02);
  BrandMarkPainter(onDark: true).paint(canvas, Size.square(side));
  canvas.restore();
}

void main() {
  testWidgets('generate launcher icon sources', (tester) async {
    await tester.runAsync(() async {
      // Full icon: opaque navy square (iOS and legacy Android need no transparency).
      await _write('assets/branding/icon.png', (canvas) {
        const rect = Rect.fromLTWH(0, 0, _size, _size);
        canvas.drawRect(
          rect,
          Paint()
            ..shader = const LinearGradient(
              colors: [VmColors.navy, VmColors.navySoft],
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
            ).createShader(rect),
        );
        _mark(canvas, 0.72);
      });
      // Adaptive foreground: transparent. flutter_launcher_icons insets it 16%, so 0.82 lands at ~56%, inside the safe zone.
      await _write('assets/branding/icon_foreground.png', (canvas) => _mark(canvas, 0.82));
    });
    expect(File('assets/branding/icon.png').existsSync(), isTrue);
    expect(File('assets/branding/icon_foreground.png').existsSync(), isTrue);
  });
}
