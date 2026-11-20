import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../network/api_client.dart';
import '../session/session_provider.dart';

/// Placement keys the app knows. Create placements with these keys in the
/// admin panel (Engagement → Ads); anything else is ignored.
abstract final class AdKeys {
  static const homeBanner = 'home_banner';
  static const practiceBanner = 'practice_banner';
  static const quizResultInterstitial = 'quiz_result_interstitial';
}

class AdPlacementConfig {
  const AdPlacementConfig({
    required this.key,
    required this.format,
    required this.androidUnitId,
    this.iosUnitId,
    this.dailyCap,
    this.minIntervalSec,
  });

  final String key;
  final String format;
  final String androidUnitId;
  final String? iosUnitId;
  final int? dailyCap;
  final int? minIntervalSec;

  String? get unitId => defaultTargetPlatform == TargetPlatform.iOS ? iosUnitId : androidUnitId;

  factory AdPlacementConfig.fromJson(Map<String, dynamic> j) => AdPlacementConfig(
        key: j['key'] as String,
        format: j['format'] as String,
        androidUnitId: j['androidUnitId'] as String,
        iosUnitId: j['iosUnitId'] as String?,
        dailyCap: (j['dailyCap'] as num?)?.toInt(),
        minIntervalSec: (j['minIntervalSec'] as num?)?.toInt(),
      );
}

/// What the server says this learner may see. Premium learners get nothing;
/// under-18s (or unknown age) get child-directed, non-personalised requests.
class AdsConfig {
  const AdsConfig({this.enabled = false, this.childDirected = true, this.nonPersonalized = true, this.maxAdContentRating = 'G', this.placements = const {}});

  final bool enabled;
  final bool childDirected;
  final bool nonPersonalized;
  final String maxAdContentRating;
  final Map<String, AdPlacementConfig> placements;

  static const off = AdsConfig();

  factory AdsConfig.fromJson(Map<String, dynamic> j) => AdsConfig(
        enabled: j['enabled'] == true,
        // Fail safe: anything missing is treated as a child.
        childDirected: j['childDirected'] != false,
        nonPersonalized: j['nonPersonalized'] != false,
        maxAdContentRating: j['maxAdContentRating'] as String? ?? 'G',
        placements: {
          for (final p in (j['placements'] as List? ?? const []))
            (p as Map)['key'] as String: AdPlacementConfig.fromJson(Map<String, dynamic>.from(p)),
        },
      );

  AdPlacementConfig? placement(String key, String format) {
    final p = placements[key];
    return enabled && p != null && p.format == format && (p.unitId?.isNotEmpty ?? false) ? p : null;
  }
}

/// Ads only run on Android/iOS, for signed-in learners, never in demo mode.
bool get adsSupported => !kIsWeb && (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS);

final adsConfigProvider = FutureProvider<AdsConfig>((ref) async {
  final session = ref.watch(sessionProvider);
  if (!adsSupported || session.isDemo || !session.isAuthenticated) return AdsConfig.off;
  try {
    final res = await ref.read(apiClientProvider).get('/ads/config');
    final config = AdsConfig.fromJson(Map<String, dynamic>.from(res['data'] as Map? ?? {}));
    if (config.enabled) await _initialize(config);
    return config;
  } catch (_) {
    return AdsConfig.off;
  }
});

bool _initialized = false;

Future<void> _initialize(AdsConfig c) async {
  await MobileAds.instance.updateRequestConfiguration(
    RequestConfiguration(
      // Child treatment for under-18s and unknown age (DPDP).
      ageRestrictedTreatment: c.childDirected ? AgeRestrictedTreatment.child : AgeRestrictedTreatment.unspecified,
      maxAdContentRating: c.maxAdContentRating == 'G' ? MaxAdContentRating.g : MaxAdContentRating.pg,
    ),
  );
  if (!_initialized) {
    await MobileAds.instance.initialize();
    _initialized = true;
  }
}

AdRequest _request(AdsConfig c) => AdRequest(nonPersonalizedAds: c.nonPersonalized);

/// Daily cap and minimum gap per placement, kept on the device.
class _Frequency {
  static String _day() => DateTime.now().toIso8601String().substring(0, 10);

  static Future<bool> allowed(AdPlacementConfig p) async {
    final prefs = await SharedPreferences.getInstance();
    final count = prefs.getString('ad_day_${p.key}') == _day() ? (prefs.getInt('ad_count_${p.key}') ?? 0) : 0;
    if (p.dailyCap != null && count >= p.dailyCap!) return false;
    final last = prefs.getInt('ad_last_${p.key}') ?? 0;
    if (p.minIntervalSec != null && DateTime.now().millisecondsSinceEpoch - last < p.minIntervalSec! * 1000) return false;
    return true;
  }

  static Future<void> shown(AdPlacementConfig p) async {
    final prefs = await SharedPreferences.getInstance();
    final today = _day();
    final count = prefs.getString('ad_day_${p.key}') == today ? (prefs.getInt('ad_count_${p.key}') ?? 0) : 0;
    await prefs.setString('ad_day_${p.key}', today);
    await prefs.setInt('ad_count_${p.key}', count + 1);
    await prefs.setInt('ad_last_${p.key}', DateTime.now().millisecondsSinceEpoch);
  }
}

/// A banner for [placementKey] when the panel has it switched on; otherwise nothing.
class AdBanner extends ConsumerStatefulWidget {
  const AdBanner(this.placementKey, {super.key});
  final String placementKey;

  @override
  ConsumerState<AdBanner> createState() => _AdBannerState();
}

class _AdBannerState extends ConsumerState<AdBanner> {
  BannerAd? _ad;
  bool _loaded = false;
  bool _requested = false;

  Future<void> _load(AdsConfig config) async {
    _requested = true;
    final p = config.placement(widget.placementKey, 'BANNER');
    if (p == null || !await _Frequency.allowed(p)) return;
    final ad = BannerAd(
      adUnitId: p.unitId!,
      size: AdSize.banner,
      request: _request(config),
      listener: BannerAdListener(
        onAdLoaded: (_) {
          if (!mounted) return;
          setState(() => _loaded = true);
          unawaited(_Frequency.shown(p));
        },
        onAdFailedToLoad: (ad, _) => ad.dispose(),
      ),
    );
    _ad = ad;
    await ad.load();
  }

  @override
  void dispose() {
    _ad?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final config = ref.watch(adsConfigProvider).valueOrNull;
    if (config != null && !_requested) unawaited(_load(config));
    final ad = _ad;
    if (!_loaded || ad == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Center(
        child: SizedBox(width: ad.size.width.toDouble(), height: ad.size.height.toDouble(), child: AdWidget(ad: ad)),
      ),
    );
  }
}

/// Shows a full-screen ad for [placementKey] if allowed; returns right away otherwise.
Future<void> maybeShowInterstitial(WidgetRef ref, String placementKey) async {
  final config = ref.read(adsConfigProvider).valueOrNull;
  final p = config?.placement(placementKey, 'INTERSTITIAL');
  if (config == null || p == null || !await _Frequency.allowed(p)) return;
  await InterstitialAd.load(
    adUnitId: p.unitId!,
    request: _request(config),
    adLoadCallback: InterstitialAdLoadCallback(
      onAdLoaded: (ad) {
        ad.fullScreenContentCallback = FullScreenContentCallback(
          onAdDismissedFullScreenContent: (a) => a.dispose(),
          onAdFailedToShowFullScreenContent: (a, _) => a.dispose(),
        );
        unawaited(_Frequency.shown(p));
        ad.show();
      },
      onAdFailedToLoad: (_) {},
    ),
  );
}
