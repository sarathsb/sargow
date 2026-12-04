import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/painting.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/study_plan_api.dart';

/// One line of the printed plan.
class PdfLine {
  const PdfLine(this.text, {this.heading = false});
  final String text;
  final bool heading;
}

/// The plan as text lines. No learner name or school, like the share card.
List<PdfLine> planLines(
  AppStrings s,
  StudyPlan plan,
  List<ChapterGroup> groups,
) {
  return [
    PdfLine(s.t('My study plan', 'എന്റെ പഠന പ്ലാൻ'), heading: true),
    PdfLine(
      s.t(
        '${plan.done} of ${plan.total} tasks done (${plan.percent}%)',
        '${plan.total} ടാസ്കിൽ ${plan.done} പൂർത്തിയായി (${plan.percent}%)',
      ),
    ),
    PdfLine(s.t('Exam dates', 'പരീക്ഷാ തീയതികൾ'), heading: true),
    for (final sub in plan.subjects)
      PdfLine('${vmLocalized(sub.name, ml: s.ml)}: ${sub.examDate ?? '-'}'),
    for (final group in groups) ...[
      PdfLine(vmLocalized(group.name, ml: s.ml), heading: true),
      for (final c in group.chapters)
        PdfLine(
          '${c.done ? '[x]' : '[  ]'} ${vmLocalized(c.name, ml: s.ml)}'
          '${c.done || c.plannedOn == null ? '' : '  (${c.plannedOn})'}',
        ),
    ],
  ];
}

// A4 at 150 dpi.
const _width = 1240.0;
const _height = 1754.0;
const _margin = 90.0;

/// Pages are drawn by Flutter and placed in the PDF as pictures, because the
/// pdf package cannot shape Malayalam text.
Future<Uint8List> buildPlanPdf(List<PdfLine> lines) async {
  final doc = pw.Document();
  var next = 0;
  while (next < lines.length) {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder);
    canvas.drawRect(
      const Rect.fromLTWH(0, 0, _width, _height),
      Paint()..color = const Color(0xFFFFFFFF),
    );
    var y = _margin;
    while (next < lines.length) {
      final line = lines[next];
      final painter = TextPainter(
        text: TextSpan(
          text: line.text,
          style: TextStyle(
            color: VmColors.navy,
            fontSize: line.heading ? 34 : 24,
            fontWeight: line.heading ? FontWeight.w700 : FontWeight.w400,
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout(maxWidth: _width - 2 * _margin);
      final gap = line.heading ? 28.0 : 0.0;
      // A heading stays with the line after it.
      final needed = gap + painter.height + (line.heading ? 60 : 0);
      if (y > _margin && y + needed > _height - _margin) {
        painter.dispose();
        break;
      }
      painter.paint(canvas, Offset(_margin, y + gap));
      y += gap + painter.height + 10;
      painter.dispose();
      next++;
    }
    final picture = recorder.endRecording();
    final image = await picture.toImage(_width.toInt(), _height.toInt());
    final png = await image.toByteData(format: ui.ImageByteFormat.png);
    picture.dispose();
    image.dispose();
    final page = pw.MemoryImage(png!.buffer.asUint8List());
    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a4,
        margin: pw.EdgeInsets.zero,
        build: (_) => pw.Image(page, fit: pw.BoxFit.contain),
      ),
    );
  }
  return doc.save();
}
