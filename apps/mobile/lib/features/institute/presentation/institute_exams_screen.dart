import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/org/org_context.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/institute_repository.dart';

class InstituteExamsScreen extends ConsumerStatefulWidget {
  const InstituteExamsScreen({super.key});

  @override
  ConsumerState<InstituteExamsScreen> createState() =>
      _InstituteExamsScreenState();
}

class _InstituteExamsScreenState extends ConsumerState<InstituteExamsScreen> {
  List<Map<String, dynamic>> _exams = const [];
  String? _error;
  String? _message;
  bool _loading = true;
  bool _presentation = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final session = ref.read(sessionProvider);
    final orgId = ref.read(activeOrganizationIdProvider);
    setState(() {
      _loading = true;
      _error = null;
    });
    if (orgId == null || orgId == 'demo-org') {
      if (session.isDemo) {
        _applyPresentation();
      } else {
        if (!mounted) return;
        setState(() {
          _exams = const [];
          _presentation = false;
          _loading = false;
          _error = orgId == null
              ? 'Select an institute from the hub.'
              : null;
        });
      }
      return;
    }
    try {
      final exams =
          await ref.read(instituteRepositoryProvider).scheduledAssessments(orgId);
      if (!mounted) return;
      setState(() {
        _exams = exams;
        _presentation = false;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      if (session.isDemo) {
        _applyPresentation();
      } else {
        setState(() {
          _exams = const [];
          _presentation = false;
          _loading = false;
          _error = e.toString();
        });
      }
    }
  }

  void _applyPresentation() {
    setState(() {
      _presentation = true;
      _loading = false;
      _exams = PresentationData.exams
          .map(
            (e) => {
              'id': e['id'],
              'title': e['title'],
              'status': e['status'],
              'startsAt': e['startsAt'],
              'batch': {'name': e['batch']},
            },
          )
          .toList();
    });
  }

  Future<void> _start(String assessmentId, String? quizId) async {
    if (_presentation) {
      setState(() => _message = 'Demo mode — connect API to start live exams.');
      return;
    }
    final orgId = ref.read(activeOrganizationIdProvider);
    if (orgId == null) return;
    setState(() => _message = null);
    try {
      final started = await ref
          .read(instituteRepositoryProvider)
          .startAssessment(orgId, assessmentId);
      final resolvedQuizId =
          quizId ?? (started['quiz'] as Map?)?['id']?.toString();
      if (!mounted) return;
      if (resolvedQuizId != null && resolvedQuizId.isNotEmpty) {
        context.push('/quiz/$resolvedQuizId/play');
      } else {
        setState(() =>
            _message = 'Assessment started. Open quiz player from Quiz tab.');
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: const Text('Institute exams')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                children: [
                  if (_presentation)
                    const Padding(
                      padding: EdgeInsets.only(bottom: 12),
                      child: VmChip('Presentation mode · sample exams',
                          accent: true),
                    ),
                  if (_error != null)
                    Text(_error!, style: const TextStyle(color: VmColors.danger)),
                  if (_message != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: VmChip(_message!, accent: true),
                    ),
                  Text(
                    'Classroom assessments',
                    style: Theme.of(context).textTheme.headlineMedium,
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Scheduled papers from your institute batches.',
                    style: Theme.of(context).textTheme.bodyLarge,
                  ),
                  const SizedBox(height: 16),
                  if (_exams.isEmpty && !_presentation)
                    Text(
                      'No scheduled exams yet.',
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                  ..._exams.map((e) {
                    final batch = e['batch'] as Map?;
                    final quizId = (e['quiz'] as Map?)?['id']?.toString();
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: VmColors.line.withValues(alpha: 0.6)),
                          boxShadow: VmShadows.card,
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              e['title']?.toString() ?? 'Exam',
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                color: VmColors.ink,
                                fontSize: 16,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              '${batch?['name'] ?? 'Batch'} · ${e['startsAt'] ?? e['status']}',
                              style: Theme.of(context).textTheme.bodyMedium,
                            ),
                            const SizedBox(height: 12),
                            FilledButton(
                              onPressed: () =>
                                  _start(e['id'] as String, quizId),
                              child: const Text('Open exam'),
                            ),
                          ],
                        ),
                      ),
                    );
                  }),
                ],
              ),
            ),
    );
  }
}
