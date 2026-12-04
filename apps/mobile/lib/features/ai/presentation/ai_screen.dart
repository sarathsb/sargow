import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';

class _Message {
  const _Message(this.text, {this.mine = false});
  final String text;
  final bool mine;
}

/// Mithru AI. The ai-gateway (FR-AI) has not shipped: demo mode plays canned
/// sample replies, and live sessions see a notice instead of a chat box.
class AiScreen extends ConsumerStatefulWidget {
  const AiScreen({super.key});

  @override
  ConsumerState<AiScreen> createState() => _AiScreenState();
}

class _AiScreenState extends ConsumerState<AiScreen> {
  final List<_Message> _messages = [
    const _Message('Why is there a minus sign in Faraday’s law?', mine: true),
    const _Message(
      'The minus sign is Lenz’s law. The induced current always flows so that it opposes the change in flux that produced it.',
    ),
  ];

  static const _samples = {
    'Summarise chapter':
        'Chapter 3 in 4 points: changing flux induces emf; Faraday’s law; Lenz’s law; AC generator and transformer.',
    'Explain in Malayalam':
        'ഫ്ലക്സിൽ വരുന്ന മാറ്റത്തെ എതിർക്കുന്ന ദിശയിലാണ് പ്രേരിത വൈദ്യുതി ഒഴുകുന്നത്. ഇതാണ് ലെൻസ് നിയമം.',
  };

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final isDemo = ref.watch(sessionProvider).isDemo;
    return Scaffold(
      appBar: AppBar(title: const Text('Mithru AI')),
      body: isDemo
          ? _demoChat(s)
          : Center(
              child: VmComingSoon(
                icon: CupertinoIcons.sparkles,
                title: s.t('Mithru AI is coming soon', 'മിത്രു എ.ഐ ഉടൻ വരുന്നു'),
                message: s.t(
                  'Ask doubts in English or Malayalam, and snap a photo of any question.',
                  'സംശയങ്ങൾ മലയാളത്തിലോ ഇംഗ്ലീഷിലോ ചോദിക്കാം, ചോദ്യത്തിന്റെ ഫോട്ടോ എടുക്കാം.',
                ),
              ),
            ),
    );
  }

  Widget _demoChat(AppStrings s) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
            children: [
              const DemoBanner(),
              for (final m in _messages)
                Align(
                  alignment:
                      m.mine ? Alignment.centerRight : Alignment.centerLeft,
                  child: Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    constraints: const BoxConstraints(maxWidth: 300),
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: m.mine ? null : VmColors.card,
                      gradient: m.mine ? VmColors.brandGradient : null,
                      boxShadow: m.mine ? VmShadows.glow : VmShadows.card,
                      borderRadius: BorderRadius.only(
                        topLeft: const Radius.circular(14),
                        topRight: const Radius.circular(14),
                        bottomLeft: Radius.circular(m.mine ? 22 : 6),
                        bottomRight: Radius.circular(m.mine ? 6 : 22),
                      ),
                    ),
                    child: Text(
                      m.text,
                      style: TextStyle(
                        fontSize: 15,
                        height: 1.45,
                        color: m.mine ? Colors.white : VmColors.ink,
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
        SafeArea(
          child: Container(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
            decoration: BoxDecoration(
              color: VmColors.card,
              border: Border(top: BorderSide(color: VmColors.line)),
            ),
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final entry in _samples.entries)
                  OutlinedButton(
                    onPressed: () => setState(() {
                      _messages
                        ..add(_Message(entry.key, mine: true))
                        ..add(_Message(entry.value));
                    }),
                    child: Text(entry.key),
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
