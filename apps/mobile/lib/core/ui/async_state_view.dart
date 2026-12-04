import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import '../theme/app_theme.dart';
import 'loading.dart';

class AsyncStateView extends StatelessWidget {
  const AsyncStateView({
    super.key,
    required this.loading,
    this.error,
    this.isEmpty = false,
    this.emptyTitle = 'Nothing here yet',
    this.emptyMessage = 'Check back later or pull to refresh.',
    this.onRetry,
    this.shape = VmLoadingShape.list,
    required this.child,
  });

  final bool loading;
  final String? error;
  final bool isEmpty;
  final String emptyTitle;
  final String emptyMessage;
  final VoidCallback? onRetry;
  final Widget child;
  final VmLoadingShape shape;

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return Align(
        alignment: Alignment.topCenter,
        child: VmLoading(shape: shape),
      );
    }
    if (error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(CupertinoIcons.wifi_slash, color: VmColors.muted, size: 36),
              const SizedBox(height: 12),
              Text(
                'Something went wrong',
                style: Theme.of(context).textTheme.titleLarge,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              Text(
                error!,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium,
              ),
              if (onRetry != null) ...[
                const SizedBox(height: 16),
                FilledButton(onPressed: onRetry, child: const Text('Retry')),
              ],
            ],
          ),
        ),
      );
    }
    if (isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(emptyTitle, style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 8),
              Text(
                emptyMessage,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium,
              ),
              if (onRetry != null) ...[
                const SizedBox(height: 16),
                OutlinedButton(onPressed: onRetry, child: const Text('Refresh')),
              ],
            ],
          ),
        ),
      );
    }
    return VmFadeIn(child: child);
  }
}

class DemoBanner extends StatelessWidget {
  const DemoBanner({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: VmColors.accentSoft,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: VmColors.accent.withValues(alpha: 0.35)),
      ),
      child: Text(
        'Demo mode — sample data only. Sign in for live APIs.',
        style: TextStyle(
          color: VmColors.marigoldText,
          fontWeight: FontWeight.w600,
          fontSize: 12,
        ),
      ),
    );
  }
}

/// For screens that build straight from server maps: a missing or wrong-typed
/// field shows a retry message instead of a red crash screen.
class VmGuard extends StatelessWidget {
  const VmGuard({
    super.key,
    required this.builder,
    this.onRetry,
    this.fallback,
  });

  final Widget Function() builder;
  final VoidCallback? onRetry;
  final Widget? fallback;

  @override
  Widget build(BuildContext context) {
    try {
      return builder();
    } catch (error, stack) {
      debugPrint('VmGuard: unreadable server data: $error\n$stack');
      return fallback ??
          AsyncStateView(
            loading: false,
            error: 'We could not read this. Please try again.',
            onRetry: onRetry,
            child: const SizedBox.shrink(),
          );
    }
  }
}
