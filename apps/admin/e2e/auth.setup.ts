import { expect, test as setup } from '@playwright/test';

// Seeded super admin (apps/api/prisma/seed.ts). Override for other environments.
const email = process.env.E2E_ADMIN_EMAIL ?? 'admin@sargow.local';
const password = process.env.E2E_ADMIN_PASSWORD ?? 'Admin@12345';

setup('sign in as the seeded admin', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await page.context().storageState({ path: 'e2e/.auth/admin.json' });
});
