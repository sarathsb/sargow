import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/quiz_models.dart';

/// Where the learner types the answer to a NUMERIC or FILL_BLANK question.
/// [correct] is null until the answer is checked; then the field locks.
class TypedAnswerField extends StatefulWidget {
  const TypedAnswerField({
    super.key,
    required this.numeric,
    required this.initial,
    required this.strings,
    required this.onChanged,
    this.correct,
    this.enabled = true,
  });

  final bool numeric;
  final String initial;
  final AppStrings strings;
  final ValueChanged<String> onChanged;
  final bool? correct;
  final bool enabled;

  @override
  State<TypedAnswerField> createState() => _TypedAnswerFieldState();
}

class _TypedAnswerFieldState extends State<TypedAnswerField> {
  late final TextEditingController _controller =
      TextEditingController(text: widget.initial);

  @override
  void didUpdateWidget(TypedAnswerField old) {
    super.didUpdateWidget(old);
    // The server may hand back a trimmed answer after a check.
    if (widget.correct != null && widget.initial != _controller.text) {
      _controller.text = widget.initial;
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.strings;
    final tone = widget.correct == null
        ? null
        : widget.correct!
            ? VmColors.success
            : VmColors.danger;
    final border = tone == null
        ? null
        : OutlineInputBorder(
            borderRadius: BorderRadius.circular(12),
            borderSide: BorderSide(color: tone, width: 2),
          );
    return TextField(
      key: const ValueKey('typed-answer'),
      controller: _controller,
      enabled: widget.enabled,
      maxLength: maxTypedAnswerLength,
      textInputAction: TextInputAction.done,
      keyboardType: widget.numeric
          ? const TextInputType.numberWithOptions(signed: true, decimal: true)
          : TextInputType.text,
      inputFormatters: widget.numeric
          ? [FilteringTextInputFormatter.allow(RegExp(r'[0-9.,+\-]'))]
          : null,
      style: const TextStyle(fontSize: 18),
      decoration: InputDecoration(
        labelText: widget.numeric
            ? s.t('Your answer (a number)', 'നിങ്ങളുടെ ഉത്തരം (സംഖ്യ)')
            : s.t('Type your answer', 'ഉത്തരം ടൈപ്പ് ചെയ്യൂ'),
        counterText: '',
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
        enabledBorder: border,
        disabledBorder: border,
        focusedBorder: border,
      ),
      onChanged: widget.onChanged,
    );
  }
}
