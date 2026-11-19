import { expect, test } from '@playwright/test';

test.describe('P0 foundation', () => {
  test('login validates input before calling the API', async ({ browser }) => {
    const page = await browser.newPage({ storageState: { cookies: [], origins: [] } });
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await expect(page.getByText('Enter your password')).toBeVisible();
    await page.close();
  });

  test('shell: sidebar, breadcrumbs, collapse and theme persist', async ({ page }) => {
    await page.goto('/settings/audit');
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    await expect(nav.getByRole('link', { name: 'Audit log' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Settings');

    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
    await page.getByRole('button', { name: 'Expand sidebar' }).click();

    const before = await page.locator('html').getAttribute('data-theme');
    await page.getByRole('button', { name: 'Toggle dark mode' }).click();
    const after = await page.locator('html').getAttribute('data-theme');
    expect(after).not.toBe(before);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', after!);
  });

  test('command palette navigates with the keyboard', async ({ page }) => {
    await page.goto('/settings/profile');
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.keyboard.type('audit log');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/settings\/audit/);
    await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible();
  });

  test('notifications bell opens the real inbox', async ({ page }) => {
    await page.goto('/settings/profile');
    await page.getByRole('button', { name: /Notifications/ }).click();
    await expect(page.getByText(/You're all caught up|Mark all read/).first()).toBeVisible();
  });

  test('audit log: server-side sort, filter, paging, columns and CSV', async ({ page }) => {
    await page.goto('/settings/audit');
    const rows = page.locator('tbody tr');
    await expect(rows.first()).toBeVisible();

    await page.getByRole('button', { name: 'Action', exact: true }).click();
    await expect(page).toHaveURL(/sort=action%3Aasc/);

    await page.getByRole('combobox', { name: 'Action' }).click();
    const option = page.getByRole('option').nth(1);
    const chosen = (await option.textContent())!.trim();
    await option.click();
    await expect(page).toHaveURL(new RegExp(`action=${chosen}`));
    await expect(rows.first().locator('td').nth(2)).toHaveText(chosen);

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page).not.toHaveURL(/action=/);

    await page.getByRole('combobox', { name: 'Rows per page' }).click();
    await page.getByRole('option', { name: '10', exact: true }).click();
    await expect(page).toHaveURL(/limit=10/);
    await expect(rows).toHaveCount(10);
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText(/^Page 2 of/)).toBeVisible();

    await page.getByRole('button', { name: 'Columns' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'IP address' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('columnheader', { name: 'IP' })).toHaveCount(0);

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'CSV' }).click();
    expect((await download).suggestedFilename()).toMatch(/^audit-logs-page2\.csv$/);

    await rows.first().click();
    await expect(page.getByRole('dialog')).toContainText('before');
  });

  test('profile form: validation, unsaved-changes guard and save', async ({ page }) => {
    await page.goto('/settings/profile');
    const name = page.getByLabel('Display name');
    await expect(name).not.toHaveValue('');
    const original = await name.inputValue();

    await name.fill('x');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('At least 2 characters')).toBeVisible();

    await page.getByRole('link', { name: 'Audit log' }).click();
    await expect(page.getByRole('alertdialog')).toContainText('Leave without saving?');
    await page.getByRole('button', { name: 'Cancel' }).last().click();
    await expect(page).toHaveURL(/\/settings\/profile/);

    await name.fill(`${original} E2E`);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Profile saved')).toBeVisible();

    // Put the seed name back.
    await name.fill(original);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Profile saved').first()).toBeVisible();
  });

  test('legacy pages still render inside the new shell', async ({ page }) => {
    await page.goto('/content/questions/import');
    await expect(page.locator('.legacy')).toBeVisible();
    await expect(page.locator('.legacy h1, .legacy h2').first()).toBeVisible();
  });
});
