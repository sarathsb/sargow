import { expect, test } from '@playwright/test';

const API = process.env.E2E_API_URL ?? 'http://localhost:3100/api/v1';
const stamp = () => Date.now().toString(36).toUpperCase();

test.describe('P4 revenue', () => {
  test('plans: create, sync for auto-pay, take off sale', async ({ page }) => {
    const code = `e2e_${stamp().toLowerCase()}`;
    await page.goto('/revenue/plans');
    await page.getByRole('button', { name: 'New plan' }).click();
    await page.getByLabel('Code').fill(code);
    await page.getByLabel('Price (₹)').fill('149');
    await page.getByLabel('Name (English)').fill(`E2E ${code}`);
    await page.getByRole('button', { name: 'Save plan' }).click();
    const card = page.locator('[data-slot="card"]', { hasText: code });
    await expect(card).toContainText('₹149');
    await expect(card).toContainText('Auto-pay needs sync');
    await card.getByRole('button', { name: 'Sync' }).click();
    await expect(card).toContainText('Auto-pay ready');
    await card.getByRole('button', { name: /^Edit / }).click();
    await page.getByRole('checkbox', { name: 'On sale' }).click();
    await page.getByRole('button', { name: 'Save plan' }).click();
    await expect(card).toContainText('Off sale');
  });

  test('coupons: create and switch off', async ({ page }) => {
    const code = `E2E${stamp()}`.slice(0, 20);
    await page.goto('/revenue/coupons');
    await page.getByRole('button', { name: 'New coupon' }).click();
    await page.getByLabel('Code').fill(code);
    await page.getByLabel('Discount value').fill('15');
    await page.getByRole('button', { name: 'Save coupon' }).click();
    const row = page.locator('tbody tr', { hasText: code });
    await expect(row).toContainText('15% off');
    await row.getByRole('button', { name: `Edit ${code}` }).click();
    await page.getByRole('checkbox', { name: 'Active' }).click();
    await page.getByRole('button', { name: 'Save coupon' }).click();
    await expect(row).toContainText('Off');
  });

  test('transactions: a paid plan shows a receipt and can be partly refunded', async ({ page, request }) => {
    // An adult learner buys the monthly plan through the dev payment stub (no real money).
    // Under-18s (and anyone with no birth year) cannot buy, so make a fresh adult.
    const email = `e2e-buyer-${stamp().toLowerCase()}@sargow.local`;
    const signup = await request.post(`${API}/auth/register`, { data: { email, password: `E2e@${stamp()}x9`, displayName: 'E2E Buyer' } });
    const token = (await signup.json()).data.accessToken as string;
    const headers = { Authorization: `Bearer ${token}` };
    expect((await request.patch(`${API}/users/me/preferences`, { headers, data: { birthYear: 1990 } })).ok()).toBeTruthy();
    const co = await (await request.post(`${API}/subscription/create`, { headers, data: { planCode: 'monthly_basic' } })).json();
    const paymentId = co.data.paymentId as string;
    const gatewayId = `pay_e2e_${stamp()}`;
    const verify = await request.post(`${API}/payments/verify`, { headers, data: { paymentId, providerPaymentId: gatewayId, providerSignature: 'stub_e2e' } });
    expect(verify.ok()).toBeTruthy();

    await page.goto('/revenue/transactions?status=SUCCESS');
    await page.getByPlaceholder('Email, name, receipt or gateway ID').fill(gatewayId);
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect(page.locator('tbody tr').first()).toContainText('Paid');
    await page.locator('tbody tr').first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(/SGW-RCPT-\d{4}-\d{6}/);
    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Receipt PDF' }).click();
    expect((await download).suggestedFilename()).toMatch(/^SGW-RCPT-\d{4}-\d{6}\.pdf$/);

    await dialog.getByRole('button', { name: 'Refund' }).click();
    await dialog.getByLabel(/Refund amount/).fill('10');
    await dialog.getByLabel('Reason').fill('E2E goodwill partial refund');
    await dialog.getByRole('checkbox', { name: /End the learner/ }).click();
    await dialog.getByRole('button', { name: 'Refund ₹10' }).click();
    // Refunds ask for the password again.
    const reauth = page.getByRole('dialog', { name: 'Confirm it is you' });
    await reauth.getByLabel('Password').fill(process.env.E2E_ADMIN_PASSWORD ?? 'Admin@12345');
    await reauth.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText(/Refund started/)).toBeVisible();
    await expect(dialog).toContainText('E2E goodwill partial refund');

    // Learners can download only their own receipts.
    const own = await request.get(`${API}/payments/${paymentId}/receipt.pdf`, { headers });
    expect(own.headers()['content-type']).toContain('application/pdf');
  });

  test('subscriptions: filter and add free days', async ({ page }) => {
    await page.goto('/revenue/subscriptions?status=ACTIVE');
    const row = page.locator('tbody tr').first();
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Add days' }).click();
    await page.getByLabel('Days to add').fill('3');
    await page.getByLabel(/Reason/).fill('E2E goodwill days');
    await page.getByRole('button', { name: 'Add 3 days' }).click();
    await expect(page.getByText('Days added')).toBeVisible();
  });
});
