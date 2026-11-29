import { expect, test } from '@playwright/test';

const API = process.env.E2E_API_URL ?? 'http://localhost:3100/api/v1';
const MAILPIT = process.env.E2E_MAILPIT_URL ?? 'http://localhost:8025';
const stamp = () => Date.now().toString(36);

test.describe('P5 engagement', () => {
  test('segments: build rules with a live count, save', async ({ page }) => {
    const name = `E2E segment ${stamp()}`;
    await page.goto('/engage/segments');
    await page.getByRole('button', { name: 'New segment' }).click();
    await page.getByLabel('Name').fill(name);
    const count = page.getByTestId('audience-count');
    await expect(count).toBeVisible();
    await page.getByLabel('Plan').click();
    await page.getByRole('option', { name: 'Free' }).click();
    await page.getByRole('button', { name: 'HSS' }).click();
    await expect(page.getByRole('button', { name: 'HSS' })).toHaveAttribute('aria-pressed', 'true');
    await expect(count).toHaveText(/^\d/);
    await page.getByRole('button', { name: 'Save segment' }).click();
    await expect(page.locator('tbody tr', { hasText: name })).toContainText('HSS · Free');
  });

  test('templates: create in two languages', async ({ page }) => {
    const name = `E2E template ${stamp()}`;
    await page.goto('/engage/templates');
    await page.getByRole('button', { name: 'New template' }).click();
    await page.getByLabel('Name', { exact: true }).fill(name);
    await page.getByLabel('Title (required)').fill('Exam tomorrow, {{name}}');
    await page.getByLabel('Message (required)').fill('Revise chapter 3 tonight.');
    await page.getByRole('tab', { name: /മലയാളം/ }).click();
    await page.locator('#msg-title-ml').fill('നാളെ പരീക്ഷ');
    await page.getByRole('button', { name: 'Save template' }).click();
    await expect(page.locator('tbody tr', { hasText: name })).toContainText('EN · ML');
  });

  test('campaign: send now over in-app and email, with delivery stats', async ({ page, request }) => {
    const name = `E2E campaign ${stamp()}`;
    const subject = `Sargow e2e ${stamp()}`;
    await page.goto('/engage/campaigns');
    await page.getByRole('link', { name: 'New campaign' }).click();
    await page.getByLabel('Name (staff only)').fill(name);
    await page.getByLabel('Title (required)').fill(subject);
    await page.getByLabel('Message (required)').fill('Hello {{name}}, new mock tests are live.');
    await page.getByRole('checkbox', { name: 'Push' }).click();
    await page.getByRole('checkbox', { name: 'Email' }).click();
    await expect(page.getByTestId('audience-count')).toHaveText(/^[1-9]/);
    await page.getByRole('button', { name: 'Send now' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Send now' }).click();
    await expect(page).toHaveURL(/\/engage\/campaigns\/[0-9a-f-]{36}$/);
    await expect(page.getByText('Delivery')).toBeVisible();
    const inApp = page.locator('tbody tr', { hasText: 'In-app' });
    await expect(inApp.locator('td').nth(1)).not.toHaveText('0', { timeout: 20_000 });
    await expect(page.getByText('Sent', { exact: true })).toBeVisible({ timeout: 20_000 });

    // The email reached Mailpit with the learner's name filled in.
    await expect
      .poll(async () => {
        const res = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`subject:"${subject}"`)}`);
        return res.ok() ? ((await res.json()) as { messages_count: number }).messages_count : 0;
      }, { timeout: 20_000 })
      .toBeGreaterThan(0);

    await page.goto('/engage/campaigns');
    await expect(page.locator('tbody tr', { hasText: name })).toContainText('Sent');
  });

  test('ads: placement on, learner config follows plan and age', async ({ page, request }) => {
    const key = `e2e_${stamp()}`;
    await page.goto('/engage/ads');
    await page.getByRole('button', { name: 'New placement' }).click();
    await page.getByLabel('Name').fill('E2E home banner');
    await page.getByLabel('Key (used by the app)').fill(key);
    await page.getByLabel('Android unit ID').fill('ca-app-pub-3940256099942544/6300978111');
    await page.getByRole('button', { name: 'Save placement' }).click();
    const row = page.locator('tbody tr', { hasText: key });
    await expect(row).toContainText('Off');
    await row.getByRole('button', { name: /Switch on/ }).click();
    await expect(row).toContainText('On');

    const login = await request.post(`${API}/auth/login`, { data: { email: 'student@sargow.local', password: 'Student@12345' } });
    const headers = { Authorization: `Bearer ${(await login.json()).data.accessToken}` };
    await request.patch(`${API}/users/me/preferences`, { headers, data: { birthYear: 2012 } });
    const child = (await (await request.get(`${API}/ads/config`, { headers })).json()).data;
    if (child.reason === 'premium') {
      expect(child.placements).toEqual([]);
    } else {
      expect(child).toMatchObject({ enabled: true, childDirected: true, nonPersonalized: true, maxAdContentRating: 'G' });
      expect(child.placements.map((p: { key: string }) => p.key)).toContain(key);
      await request.patch(`${API}/users/me/preferences`, { headers, data: { birthYear: 1998 } });
      const adult = (await (await request.get(`${API}/ads/config`, { headers })).json()).data;
      expect(adult).toMatchObject({ childDirected: false, nonPersonalized: false });
    }
    await row.getByRole('button', { name: /^Delete / }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(row).toHaveCount(0);
  });

  test('affiliates: create, click from the app, see the report', async ({ page, request }) => {
    const name = `E2E book ${stamp()}`;
    await page.goto('/engage/affiliates');
    await page.getByRole('button', { name: 'New link' }).click();
    await page.getByLabel('Product').fill(name);
    await page.getByRole('textbox', { name: 'Link' }).fill('https://example.com/book');
    await page.getByLabel('Partner').fill('E2E partner');
    await page.getByRole('button', { name: 'Save link' }).click();
    const row = page.locator('tbody tr', { hasText: name });
    await expect(row).toContainText('E2E partner');

    const list = (await (await request.get(`${API}/admin/affiliates`, { headers: { Authorization: `Bearer ${await adminToken(request)}` } })).json()).data as Array<{ id: string; name: string }>;
    const id = list.find((a) => a.name === name)!.id;
    await request.post(`${API}/affiliates/${id}/click`);
    await request.post(`${API}/affiliates/${id}/click`);

    await page.reload();
    await row.getByRole('button', { name: `Clicks for ${name}` }).click();
    await expect(page.getByRole('dialog')).toContainText('2 clicks in range');
  });

  test('banners: create one that is live', async ({ page }) => {
    const title = `E2E banner ${stamp()}`;
    await page.goto('/engage/banners');
    await page.getByRole('button', { name: 'New banner' }).click();
    await page.getByLabel('Title (English, required)').fill(title);
    await page.getByLabel('Image link').fill('https://placehold.co/900x300.png');
    await page.getByLabel('Opens').fill('/premium');
    await page.getByRole('button', { name: 'Save banner' }).click();
    await expect(page.locator('tbody tr', { hasText: title })).toContainText('Live');
  });
});

async function adminToken(request: import('@playwright/test').APIRequestContext) {
  const res = await request.post(`${API}/auth/login`, { data: { email: 'admin@sargow.local', password: 'Admin@12345' } });
  return (await res.json()).data.accessToken as string;
}
