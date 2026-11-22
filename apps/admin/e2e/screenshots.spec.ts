import { test } from '@playwright/test';

// End-of-phase screenshots: main pages in light and dark at 1440 px (plan §5).
// Output: e2e/screenshots/<phase>/<page>-<theme>.png
const phase = process.env.PHASE ?? 'p0';
const pages = [
  { name: 'audit-log', path: '/settings/audit' },
  { name: 'profile', path: '/settings/profile' },
  { name: 'dashboard', path: '/' },
  { name: 'users', path: '/users' },
  { name: 'blogs', path: '/content/blogs' },
  { name: 'blog-editor', path: '/content/blogs/new' },
  { name: 'materials', path: '/content/materials' },
  { name: 'media', path: '/content/media' },
  { name: 'taxonomy', path: '/content/classes' },
  { name: 'questions', path: '/content/questions' },
  { name: 'question-editor', path: '/content/questions/new' },
  { name: 'quizzes', path: '/assessments/quizzes' },
  { name: 'quiz-new', path: '/assessments/quizzes/new' },
  { name: 'leaderboards', path: '/leaderboard' },
  { name: 'courses', path: '/courses' },
  { name: 'plans', path: '/revenue/plans' },
  { name: 'transactions', path: '/revenue/transactions' },
  { name: 'subscriptions', path: '/revenue/subscriptions' },
  { name: 'coupons', path: '/revenue/coupons' },
  { name: 'campaigns', path: '/engage/campaigns' },
  { name: 'campaign-new', path: '/engage/campaigns/new' },
  { name: 'segments', path: '/engage/segments' },
  { name: 'ads', path: '/engage/ads' },
  { name: 'affiliates', path: '/engage/affiliates' },
];

for (const theme of ['light', 'dark'] as const) {
  for (const p of pages) {
    test(`${p.name} (${theme})`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('sargow_theme', t), theme);
      await page.goto(p.path);
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: `e2e/screenshots/${phase}/${p.name}-${theme}.png` });
    });
  }
}

test('login (light, dark)', async ({ browser }) => {
  for (const theme of ['light', 'dark'] as const) {
    const page = await browser.newPage({ storageState: { cookies: [], origins: [] }, viewport: { width: 1440, height: 900 } });
    await page.addInitScript((t) => localStorage.setItem('sargow_theme', t), theme);
    await page.goto('/login');
    await page.screenshot({ path: `e2e/screenshots/${phase}/login-${theme}.png` });
    await page.close();
  }
});
