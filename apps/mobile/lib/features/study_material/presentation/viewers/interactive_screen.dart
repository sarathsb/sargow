import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/ui/async_state_view.dart';

/// Default sites for interactive activities; the API is the authority and
/// only ever returns links on its own allow-list.
const kInteractiveHosts = ['www.geogebra.org', 'phet.colorado.edu'];

/// The web view may only go to https pages on the starting site or an
/// allowed site (plus about:blank, which activities use for inner frames).
bool isAllowedNavigation(String url, String startUrl, List<String> hosts) {
  if (url == 'about:blank') return true;
  final uri = Uri.tryParse(url);
  final start = Uri.tryParse(startUrl);
  if (uri == null || uri.scheme != 'https') return false;
  return uri.host == start?.host || hosts.contains(uri.host);
}

/// GeoGebra / PhET style activity in a locked-down web view.
class InteractiveScreen extends ConsumerStatefulWidget {
  const InteractiveScreen({
    super.key,
    required this.url,
    required this.title,
    this.allowedHosts = kInteractiveHosts,
  });

  final String url;
  final String title;
  final List<String> allowedHosts;

  @override
  ConsumerState<InteractiveScreen> createState() => _InteractiveScreenState();
}

class _InteractiveScreenState extends ConsumerState<InteractiveScreen> {
  late final WebViewController _controller;
  int _progress = 0;
  String? _error;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(
        NavigationDelegate(
          onProgress: (p) => setState(() => _progress = p),
          onNavigationRequest: (request) =>
              isAllowedNavigation(request.url, widget.url, widget.allowedHosts)
              ? NavigationDecision.navigate
              : NavigationDecision.prevent,
          onWebResourceError: (error) {
            if (error.isForMainFrame ?? true) {
              setState(() {
                _error = ref
                    .read(appStringsProvider)
                    .t(
                      'Could not open this activity. Check your connection.',
                      'ഈ പ്രവർത്തനം തുറക്കാനായില്ല. കണക്ഷൻ പരിശോധിക്കുക.',
                    );
              });
            }
          },
        ),
      );
    _open();
  }

  void _open() {
    setState(() {
      _error = null;
      _progress = 0;
    });
    _controller.loadRequest(Uri.parse(widget.url));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.title),
        bottom: _progress < 100 && _error == null
            ? PreferredSize(
                preferredSize: const Size.fromHeight(3),
                child: LinearProgressIndicator(value: _progress / 100),
              )
            : null,
      ),
      body: AsyncStateView(
        loading: false,
        error: _error,
        onRetry: _open,
        child: WebViewWidget(controller: _controller),
      ),
    );
  }
}
