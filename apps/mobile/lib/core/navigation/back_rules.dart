/// Where Android back leads when there is no earlier page to return to.
/// Null means this is the dashboard (or another exit point): back may close
/// the app, after a warning.
String? parentRoute(String path, {required String dashboard}) {
  if (path == dashboard ||
      path == '/login' ||
      path == '/onboarding' ||
      path == '/splash') {
    return null;
  }
  if (path == '/register') return '/login';

  const sections = {
    '/learn/': '/learn',
    '/quiz/': '/quiz',
    '/mock-test/': '/mock',
    '/classes/': '/classes',
    '/institute/': '/institute',
    '/premium/': '/premium',
    '/parent/': '/parent',
    '/teach-today/': '/teach-today',
  };
  for (final entry in sections.entries) {
    if (path.startsWith(entry.key)) return entry.value;
  }
  return dashboard;
}
