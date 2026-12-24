import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../data/study_plan_api.dart';
import 'plan_pdf.dart';

import '../../../core/ui/loading.dart';
/// The text that goes with a shared card. No name, school or subject: the same for adults and children.
String shareMessage(AppStrings s, StudyPlan plan) => s.t(
  '${plan.percent}% of my study plan is done. ${plan.daysLeft} days to my next exam. Planning on Sargow, where minds grow bright.',
  'എന്റെ പഠന പ്ലാനിന്റെ ${plan.percent}% പൂർത്തിയായി. അടുത്ത പരീക്ഷയ്ക്ക് ${plan.daysLeft} ദിവസം. Sargow-ൽ പ്ലാൻ ചെയ്യുന്നു.',
);

/// A card the learner can send to friends or family. It carries numbers only, never a name.
class PlanShareSection extends ConsumerStatefulWidget {
  const PlanShareSection({super.key, required this.plan});
  final StudyPlan plan;

  @override
  ConsumerState<PlanShareSection> createState() => _PlanShareSectionState();
}

class _PlanShareSectionState extends ConsumerState<PlanShareSection> {
  final _key = GlobalKey();
  bool _busy = false;

  Future<void> _shareCard() async {
    final s = ref.read(appStringsProvider);
    setState(() => _busy = true);
    try {
      final boundary =
          _key.currentContext!.findRenderObject()! as RenderRepaintBoundary;
      final image = await boundary.toImage(pixelRatio: 3);
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      final dir = await getTemporaryDirectory();
      final file = File('${dir.path}/sargow-plan-card.png');
      await file.writeAsBytes(bytes!.buffer.asUint8List());
      await SharePlus.instance.share(
        ShareParams(
          files: [XFile(file.path, mimeType: 'image/png')],
          text: shareMessage(s, widget.plan),
        ),
      );
    } catch (_) {
      _snack(s.t('Could not share. Try again.', 'ഷെയർ ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കുക.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _exportCalendar() async {
    final s = ref.read(appStringsProvider);
    setState(() => _busy = true);
    try {
      final (name, ics) = await ref.read(studyPlanApiProvider).calendar();
      final dir = await getTemporaryDirectory();
      final file = File('${dir.path}/$name');
      await file.writeAsString(ics);
      await SharePlus.instance.share(
        ShareParams(files: [XFile(file.path, mimeType: 'text/calendar')]),
      );
    } catch (_) {
      _snack(s.t('Could not make the calendar file. Try again.', 'കലണ്ടർ ഫയൽ ഉണ്ടാക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _exportPdf() async {
    final s = ref.read(appStringsProvider);
    setState(() => _busy = true);
    try {
      final groups = await ref.read(studyPlanApiProvider).chapters();
      final bytes = await buildPlanPdf(planLines(s, widget.plan, groups));
      final dir = await getTemporaryDirectory();
      final file = File('${dir.path}/sargow-study-plan.pdf');
      await file.writeAsBytes(bytes);
      await SharePlus.instance.share(
        ShareParams(files: [XFile(file.path, mimeType: 'application/pdf')]),
      );
    } catch (_) {
      _snack(s.t('Could not make the PDF. Try again.', 'PDF ഉണ്ടാക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _snack(String text) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final plan = widget.plan;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        RepaintBoundary(
          key: _key,
          child: Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: VmColors.navy,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  s.t('My study plan', 'എന്റെ പഠന പ്ലാൻ'),
                  style: const TextStyle(color: Colors.white70),
                ),
                const SizedBox(height: 6),
                Text(
                  '${plan.percent}%',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 44,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                Text(
                  s.t('${plan.done} of ${plan.total} tasks done', '${plan.total} ടാസ്കിൽ ${plan.done} പൂർത്തിയായി'),
                  style: const TextStyle(color: Colors.white),
                ),
                const SizedBox(height: 4),
                Text(
                  s.t('${plan.daysLeft} days to my next exam', 'അടുത്ത പരീക്ഷയ്ക്ക് ${plan.daysLeft} ദിവസം'),
                  style: const TextStyle(color: Colors.white),
                ),
                const SizedBox(height: 12),
                const Text(
                  'Sargow',
                  style: TextStyle(color: VmColors.cyan, fontWeight: FontWeight.w700),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _busy ? null : _shareCard,
                icon: const Icon(CupertinoIcons.share),
                label: VmBusy(busy: _busy, child: Text(s.t('Share card', 'കാർഡ് ഷെയർ'))),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _busy ? null : _exportCalendar,
                icon: const Icon(CupertinoIcons.calendar),
                label: VmBusy(busy: _busy, child: Text(s.t('Add to calendar', 'കലണ്ടറിൽ ചേർക്കുക'))),
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          onPressed: _busy ? null : _exportPdf,
          icon: const Icon(CupertinoIcons.doc_richtext),
          label: VmBusy(busy: _busy, child: Text(s.t('Save as PDF', 'PDF ആയി സേവ് ചെയ്യുക'))),
        ),
      ],
    );
  }
}
