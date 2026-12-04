import { expect, test } from '@playwright/test';

test.describe('P1 dashboard and users', () => {
  test('dashboard: KPIs, range presets, chart metric and activity', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    const signups = page.getByRole('button', { name: /New sign-ups/ });
    await expect(signups).toContainText(/\d/);
    await expect(page.getByText(/Compared with \d{4}-\d{2}-\d{2}/)).toBeVisible();

    await page.getByRole('radio', { name: '7D' }).click();
    await expect(page).toHaveURL(/range=7d/);

    await page.getByRole('button', { name: /Quiz attempts/ }).click();
    await expect(page).toHaveURL(/metric=quiz_attempts/);
    await page.getByRole('radio', { name: 'Weekly' }).click();
    await expect(page).toHaveURL(/interval=week/);

    await page.getByRole('radio', { name: 'Custom' }).click();
    await expect(page.getByLabel('From')).toBeVisible();

    await expect(page.getByText('Recent activity')).toBeVisible();
    await expect(page.getByText('Top content')).toBeVisible();
  });

  test('users: filter, sort, open detail tabs, add and delete a note', async ({ page }) => {
    await page.goto('/users');
    const rows = page.locator('tbody tr');
    await expect(rows.first()).toBeVisible();

    await page.getByRole('combobox', { name: 'Type' }).click();
    await page.getByRole('option', { name: 'Learners' }).click();
    await expect(page).toHaveURL(/kind=learner/);
    await page.getByRole('button', { name: 'Joined' }).click();
    await expect(page).toHaveURL(/sort=createdAt%3Aasc/);

    await page.getByPlaceholder('Name, email or phone').fill('student@sargow');
    await expect(page).toHaveURL(/search=student%40sargow/);
    await expect(rows).toHaveCount(1);
    await rows.first().click();

    await expect(page).toHaveURL(/\/users\/[0-9a-f-]{36}/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Demo Student');
    for (const tab of ['Progress', 'Quiz history', 'Devices']) {
      await page.getByRole('tab', { name: tab }).click();
      await expect(page.getByRole('tabpanel')).toBeVisible();
    }

    await page.getByRole('tab', { name: 'Notes' }).click();
    const note = `E2E note ${Date.now()}`;
    await page.getByLabel('New note').fill(note);
    await page.getByRole('button', { name: 'Add note' }).click();
    await expect(page.getByText(note)).toBeVisible();
    await page.getByRole('button', { name: 'Delete note' }).first().click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText(note)).toHaveCount(0);
  });

  test('users: suspend and reactivate with a reason (bulk bar and detail)', async ({ page }) => {
    await page.goto('/users?search=student%40sargow');
    const row = page.locator('tbody tr').first();
    await expect(row).toContainText('Demo Student');
    await row.getByRole('checkbox', { name: 'Select row' }).click();
    await page.getByRole('button', { name: 'Suspend' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Suspend' })).toBeDisabled();
    await dialog.getByLabel('Reason (staff only)').fill('E2E check');
    await dialog.getByRole('button', { name: 'Suspend' }).click();
    await expect(page.getByText(/1 user suspended/)).toBeVisible();
    await expect(row).toContainText('Suspended');

    await row.click();
    await expect(page.getByText('Reason: E2E check')).toBeVisible();
    await page.getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Reactivate' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Reactivate' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Active');
  });

  test('users: saved view round-trip and server CSV export', async ({ page }) => {
    await page.goto('/users?status=active&kind=learner');
    const name = `E2E view ${Date.now()}`;
    await page.getByRole('button', { name: 'Views' }).click();
    await page.getByRole('menuitem', { name: 'Save current view…' }).click();
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText(`Saved view “${name}”`)).toBeVisible();

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page).not.toHaveURL(/status=active/);
    await page.getByRole('button', { name: 'Views' }).click();
    await page.getByRole('menuitem', { name }).click();
    await expect(page).toHaveURL(/status=active/);
    await expect(page).toHaveURL(/kind=learner/);

    await page.getByRole('button', { name: 'Views' }).click();
    await page.getByRole('button', { name: `Delete view ${name}` }).click();
    await page.keyboard.press('Escape');

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export all matching' }).click();
    // Exports ask for the password again.
    const reauth = page.getByRole('dialog', { name: 'Confirm it is you' });
    await reauth.getByLabel('Password').fill(process.env.E2E_ADMIN_PASSWORD ?? 'Admin@12345');
    await reauth.getByRole('button', { name: 'Continue' }).click();
    expect((await download).suggestedFilename()).toMatch(/^users-\d{4}-\d{2}-\d{2}\.csv$/);
  });

  test('global search finds a user from the command palette', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Control+k');
    await page.keyboard.type('student@sargow');
    const hit = page.getByRole('option', { name: /Demo Student/ });
    await expect(hit).toBeVisible();
    await hit.click();
    await expect(page).toHaveURL(/\/users\/[0-9a-f-]{36}/);
  });
});
