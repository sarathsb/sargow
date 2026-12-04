import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/ui/vm_widgets.dart';

class HomeBanner {
  const HomeBanner({required this.imageUrl, required this.title, this.linkUrl});

  factory HomeBanner.fromJson(Map<String, dynamic> json) => HomeBanner(
    imageUrl: json['imageUrl']?.toString() ?? '',
    title: json['title'],
    linkUrl: json['linkUrl']?.toString(),
  );

  final String imageUrl;
  final dynamic title;
  final String? linkUrl;
}

/// Banners switched on in the panel (GET /banners). None in demo mode.
final homeBannersProvider = FutureProvider.autoDispose<List<HomeBanner>>((ref) async {
  if (ref.watch(sessionProvider).isDemo) return const [];
  final rows = await ref.watch(apiClientProvider).getList('/banners');
  return [
    for (final raw in rows)
      HomeBanner.fromJson(Map<String, dynamic>.from(raw as Map)),
  ].where((b) => b.imageUrl.isNotEmpty).toList();
});

/// Promotions are extra: nothing is shown while loading, on error, or when there are none.
class HomeBanners extends ConsumerWidget {
  const HomeBanners({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final banners = ref.watch(homeBannersProvider).valueOrNull ?? const [];
    if (banners.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 14),
      child: AspectRatio(
        aspectRatio: 2.4,
        child: PageView(
          children: [
            for (final b in banners)
              Semantics(
                label: vmLocalized(b.title),
                button: b.linkUrl != null,
                child: GestureDetector(
                  onTap: () => _open(context, b.linkUrl),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 2),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(16),
                      child: Image.network(
                        b.imageUrl,
                        fit: BoxFit.cover,
                        errorBuilder: (_, _, _) => Center(child: Text(vmLocalized(b.title))),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Future<void> _open(BuildContext context, String? link) async {
    // The panel also accepts app paths such as /premium.
    if (link != null && link.startsWith('/') && !link.startsWith('//')) {
      context.push(link);
      return;
    }
    final uri = Uri.tryParse(link ?? '');
    // Only web links: a banner must not start calls or other apps.
    if (uri == null || (uri.scheme != 'https' && uri.scheme != 'http')) return;
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }
}
