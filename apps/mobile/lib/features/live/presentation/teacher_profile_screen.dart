import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/live_api.dart';
import 'live_widgets.dart';
import 'payment_sheet.dart';

/// A verified teacher's profile, with session types, free slots and booking.
class TeacherProfileScreen extends ConsumerStatefulWidget {
  const TeacherProfileScreen({super.key, required this.id});
  final String id;

  @override
  ConsumerState<TeacherProfileScreen> createState() =>
      _TeacherProfileScreenState();
}

class _TeacherProfileScreenState extends ConsumerState<TeacherProfileScreen> {
  Map<String, dynamic>? _t;
  String? _offeringId;
  List<Map<String, dynamic>> _days = const [];
  int _day = 0;
  String? _slot;
  bool _loading = true;
  bool _slotsLoading = false;
  bool _booking = false;
  String? _error;
  String? _slotError;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final t = await ref.read(liveApiProvider).teacher(widget.id);
      final offerings = (t['offerings'] as List? ?? const []);
      if (!mounted) return;
      setState(() => _t = t);
      if (offerings.isNotEmpty) {
        _pickOffering((offerings.first as Map)['id'] as String);
      }
    } catch (e) {
      if (mounted) setState(() => _error = apiMessage(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _pickOffering(String id) async {
    setState(() {
      _offeringId = id;
      _slot = null;
      _day = 0;
      _slotsLoading = true;
      _slotError = null;
    });
    try {
      final res = await ref.read(liveApiProvider).slots(widget.id, id);
      if (!mounted || _offeringId != id) return;
      setState(
        () => _days = [
          for (final d in (res['days'] as List? ?? const []))
            Map<String, dynamic>.from(d as Map),
        ],
      );
    } catch (e) {
      if (mounted) setState(() => _slotError = apiMessage(e));
    } finally {
      if (mounted) setState(() => _slotsLoading = false);
    }
  }

  Map<String, dynamic>? get _offering {
    for (final o in (_t?['offerings'] as List? ?? const [])) {
      if ((o as Map)['id'] == _offeringId) return Map<String, dynamic>.from(o);
    }
    return null;
  }

  Future<void> _book() async {
    final s = ref.read(appStringsProvider);
    final offering = _offering;
    if (offering == null || _slot == null) return;
    final price = offering['priceInPaise'] as num? ?? 0;
    final ok = await confirmDialog(
      context,
      title: s.t('Confirm booking', 'ബുക്കിംഗ് ഉറപ്പാക്കുക'),
      message: [
        '${offering['title']} · ${offering['durationMinutes']} ${s.t('min', 'മിനിറ്റ്')}',
        '${_t?['name']}',
        whenLabel(_slot),
        rupees(price),
        '',
        price == 0
            ? s.t(
                'You can cancel up to 2 hours before the class.',
                'ക്ലാസിന് 2 മണിക്കൂർ മുമ്പ് വരെ റദ്ദാക്കാം.',
              )
            : s.t(
                'Cancel 24 hours or more before for a full refund, or until 2 hours before for half. If the teacher cancels, you get everything back.',
                '24 മണിക്കൂർ മുമ്പ് റദ്ദാക്കിയാൽ മുഴുവൻ തുകയും, 2 മണിക്കൂർ മുമ്പ് വരെ പകുതിയും തിരികെ ലഭിക്കും. അധ്യാപകൻ റദ്ദാക്കിയാൽ മുഴുവൻ തുകയും തിരികെ ലഭിക്കും.',
              ),
      ].join('\n'),
      confirm: price == 0
          ? s.t('Book', 'ബുക്ക് ചെയ്യുക')
          : s.t('Continue to pay', 'പണമടയ്ക്കാൻ തുടരുക'),
      cancel: s.t('Back', 'തിരികെ'),
    );
    if (!ok || !mounted) return;
    setState(() => _booking = true);
    try {
      final res = await ref
          .read(liveApiProvider)
          .book(offering['id'] as String, _slot!);
      final booking = Map<String, dynamic>.from(res['booking'] as Map);
      final checkout = res['checkout'];
      if (checkout is Map && mounted) {
        await showPaymentSheet(
          context,
          ref,
          Map<String, dynamic>.from(checkout),
        );
      }
      if (mounted) context.pushReplacement('/classes/booking/${booking['id']}');
    } catch (e) {
      if (mounted) {
        showMessage(context, apiMessage(e));
        _pickOffering(offering['id'] as String);
      }
    } finally {
      if (mounted) setState(() => _booking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final t = _t;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Teacher', 'അധ്യാപകൻ'))),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        child: t == null ? const SizedBox.shrink() : _body(s, t),
      ),
      bottomNavigationBar: t == null
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
                child: FilledButton(
                  onPressed: _slot == null || _booking ? null : _book,
                  child: Text(
                    _slot == null
                        ? s.t('Pick a time', 'സമയം തിരഞ്ഞെടുക്കുക')
                        : _booking
                        ? s.t('Booking…', 'ബുക്ക് ചെയ്യുന്നു…')
                        : s.t(
                            'Book ${timeLabel(parseTime(_slot))}',
                            '${timeLabel(parseTime(_slot))} ബുക്ക് ചെയ്യുക',
                          ),
                  ),
                ),
              ),
            ),
    );
  }

  Widget _body(AppStrings s, Map<String, dynamic> t) {
    final name = t['name'] as String? ?? 'Teacher';
    final offerings = (t['offerings'] as List? ?? const []).cast<Map>();
    final quals = (t['qualifications'] as List? ?? const []).cast<Map>();
    final reviews = (t['reviews'] as List? ?? const []).cast<Map>();
    final upcoming = (t['upcomingClasses'] as List? ?? const []).cast<Map>();
    final daySlots = _days.isEmpty
        ? const <String>[]
        : (_days[_day]['slots'] as List).cast<String>();
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
      children: [
        Row(
          children: [
            VmIconTile(
              label: initials(name),
              size: 64,
              radius: 20,
              color: VmColors.marigold,
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Flexible(
                        child: Text(
                          name,
                          style: Theme.of(context).textTheme.headlineSmall,
                        ),
                      ),
                      const SizedBox(width: 6),
                      const Icon(
                        Icons.verified_rounded,
                        color: VmColors.teal,
                        size: 20,
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  StarRow(
                    rating: t['ratingAvg'] as num? ?? 0,
                    count: t['ratingCount'] as int? ?? 0,
                  ),
                  const SizedBox(height: 2),
                  Text(
                    s.t(
                      '${t['experienceYears']} yrs teaching · ${t['sessionsTaught']} sessions here',
                      '${t['experienceYears']} വർഷത്തെ പരിചയം · ${t['sessionsTaught']} ക്ലാസുകൾ',
                    ),
                    style: const TextStyle(fontSize: 12, color: VmColors.muted),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        Text(
          t['headline'] as String? ?? '',
          style: const TextStyle(
            fontWeight: FontWeight.w800,
            color: VmColors.navy,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          t['bio'] as String? ?? '',
          style: const TextStyle(height: 1.5, color: VmColors.inkSoft),
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final subject in (t['subjects'] as List? ?? const []))
              VmChip(subject as String),
            for (final lang in (t['languages'] as List? ?? const []))
              VmChip(lang as String, accent: true),
          ],
        ),
        if (quals.isNotEmpty) ...[
          const SizedBox(height: 18),
          Text(
            s.t('Qualifications', 'യോഗ്യതകൾ'),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 6),
          for (final q in quals)
            Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Row(
                children: [
                  const Icon(
                    Icons.school_outlined,
                    size: 16,
                    color: VmColors.teal,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      [
                        q['title'],
                        q['institution'],
                        q['year'],
                      ].where((v) => v != null).join(' · '),
                    ),
                  ),
                ],
              ),
            ),
        ],
        const SizedBox(height: 18),
        Text(
          s.t('Book a 1:1 class', '1:1 ക്ലാസ് ബുക്ക് ചെയ്യുക'),
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 8),
        if (offerings.isEmpty)
          Text(
            s.t(
              'This teacher has not opened bookings yet.',
              'ഈ അധ്യാപകൻ ഇതുവരെ ബുക്കിംഗ് തുറന്നിട്ടില്ല.',
            ),
            style: const TextStyle(color: VmColors.muted),
          ),
        for (final o in offerings)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: VmCard(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              borderColor: o['id'] == _offeringId
                  ? VmColors.teal
                  : VmColors.line,
              onTap: () => _pickOffering(o['id'] as String),
              child: Row(
                children: [
                  Icon(
                    o['id'] == _offeringId
                        ? Icons.radio_button_checked
                        : Icons.radio_button_off,
                    color: VmColors.teal,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          o['title'] as String,
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            color: VmColors.navy,
                          ),
                        ),
                        Text(
                          '${o['durationMinutes']} ${s.t('min', 'മിനിറ്റ്')}${o['isTrial'] == true ? ' · ${s.t('one per student', 'ഒരാൾക്ക് ഒന്ന്')}' : ''}',
                          style: const TextStyle(
                            fontSize: 12,
                            color: VmColors.muted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Text(
                    rupees(o['priceInPaise'] as num? ?? 0),
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      color: VmColors.navy,
                    ),
                  ),
                ],
              ),
            ),
          ),
        if (_offeringId != null) ...[
          const SizedBox(height: 8),
          if (_slotsLoading)
            const Padding(
              padding: EdgeInsets.all(16),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (_slotError != null)
            Text(_slotError!, style: const TextStyle(color: VmColors.danger))
          else if (_days.isEmpty)
            Text(
              s.t(
                'No free times in the next two weeks. Check back later.',
                'അടുത്ത രണ്ടാഴ്ചയിൽ ഒഴിവുള്ള സമയമില്ല. പിന്നീട് നോക്കൂ.',
              ),
              style: const TextStyle(color: VmColors.muted),
            )
          else ...[
            SizedBox(
              height: 64,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: _days.length,
                separatorBuilder: (_, _) => const SizedBox(width: 8),
                itemBuilder: (context, i) {
                  final date = DateTime.parse(_days[i]['date'] as String);
                  final selected = i == _day;
                  return InkWell(
                    borderRadius: BorderRadius.circular(14),
                    onTap: () => setState(() {
                      _day = i;
                      _slot = null;
                    }),
                    child: Container(
                      width: 58,
                      decoration: BoxDecoration(
                        color: selected ? VmColors.navy : Colors.white,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(
                          color: selected ? VmColors.navy : VmColors.line,
                        ),
                      ),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(
                            dayLabel(date).split(' ').first,
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: selected
                                  ? VmColors.onNavyMuted
                                  : VmColors.muted,
                            ),
                          ),
                          Text(
                            '${date.day}',
                            style: TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              color: selected ? Colors.white : VmColors.navy,
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final slot in daySlots)
                  ChoiceChip(
                    label: Text(timeLabel(parseTime(slot))),
                    selected: _slot == slot,
                    onSelected: (_) => setState(() => _slot = slot),
                  ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              s.t(
                'Times are shown in your phone’s time zone.',
                'സമയം നിങ്ങളുടെ ഫോണിലെ സമയമേഖലയിൽ.',
              ),
              style: const TextStyle(fontSize: 11, color: VmColors.muted),
            ),
          ],
        ],
        if (upcoming.isNotEmpty) ...[
          const SizedBox(height: 20),
          Text(
            s.t('Upcoming live classes', 'വരാനിരിക്കുന്ന ലൈവ് ക്ലാസുകൾ'),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 6),
          for (final c in upcoming)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.groups_outlined, color: VmColors.teal),
              title: Text(c['title'] as String),
              subtitle: Text(
                '${whenLabel(c['startsAt'])} · ${rupees(c['priceInPaise'] as num? ?? 0)}',
              ),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => context.push('/classes/live/${c['id']}'),
            ),
        ],
        const SizedBox(height: 20),
        Text(
          s.t('Reviews', 'അഭിപ്രായങ്ങൾ'),
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 6),
        if (reviews.isEmpty)
          Text(
            s.t(
              'No reviews yet. Reviews come only from students who attended.',
              'ഇതുവരെ അഭിപ്രായങ്ങളില്ല. ക്ലാസിൽ പങ്കെടുത്തവർക്ക് മാത്രമേ എഴുതാനാകൂ.',
            ),
            style: const TextStyle(color: VmColors.muted),
          ),
        for (final r in reviews)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: VmCard(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(
                        r['studentName'] as String? ?? 'Student',
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          color: VmColors.navy,
                        ),
                      ),
                      const Spacer(),
                      Text(
                        '★' * (r['rating'] as int? ?? 0),
                        style: const TextStyle(color: VmColors.marigold),
                      ),
                    ],
                  ),
                  if (r['comment'] != null) ...[
                    const SizedBox(height: 4),
                    Text(r['comment'] as String),
                  ],
                  if (r['teacherReply'] != null) ...[
                    const SizedBox(height: 6),
                    Text(
                      '${s.t('Reply', 'മറുപടി')}: ${r['teacherReply']}',
                      style: const TextStyle(
                        fontSize: 12,
                        color: VmColors.tealText,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
      ],
    );
  }
}
