import { expect, type Page, test } from '@playwright/test';

const stamp = () => Date.now().toString(36);

function badge(page: Page, text: string) {
  return page.locator('[data-slot="badge"]', { hasText: new RegExp(`^${text}$`) });
}

/** Picks the first exam that has a subject with a chapter. */
async function pickChapter(page: Page) {
  await page.locator('#tx-exam').click();
  const exams = await page.getByRole('option').count();
  await page.keyboard.press('Escape');
  for (let e = 0; e < exams; e++) {
    await page.locator('#tx-exam').click();
    await page.getByRole('option').nth(e).click();
    await page.locator('#tx-subject').click();
    if (!(await page.getByRole('option').count())) { await page.keyboard.press('Escape'); continue; }
    await page.getByRole('option').first().click();
    await page.locator('#tx-topic').click();
    if (await page.getByRole('option').count()) { await page.getByRole('option').first().click(); return; }
    await page.keyboard.press('Escape');
  }
  throw new Error('No chapter in the seed');
}

async function workflow(page: Page, action: string) {
  await page.getByRole('button', { name: action, exact: true }).click();
}

test.describe('P2 content and question bank', () => {
  test('blog: create in two languages, review, schedule, publish, history, archive', async ({ page }) => {
    const slug = `e2e-blog-${stamp()}`;
    await page.goto('/content/blogs/new');
    await page.getByLabel('Title').first().fill('E2E article');
    await page.getByRole('textbox', { name: 'Article (en)' }).click();
    await page.keyboard.type('Hello learners.');
    await page.getByRole('tab', { name: /हिन्दी/ }).click();
    await page.locator('#title-hi').fill('ई2ई लेख');
    await page.getByLabel('Slug').fill(slug);
    await page.getByLabel('Search title').fill('E2E search title');
    await expect(page.getByLabel('Search result preview')).toContainText('E2E search title');
    await page.getByRole('button', { name: 'Create draft' }).click();
    await expect(page).toHaveURL(/\/content\/blogs\/[0-9a-f-]{36}$/);

    await workflow(page, 'Send for review');
    await expect(badge(page, 'In review')).toBeVisible();
    await workflow(page, 'Approve');
    await workflow(page, 'Schedule');
    await page.getByRole('dialog').getByRole('button', { name: 'Schedule' }).click();
    await expect(page.getByRole('button', { name: 'Remove schedule' })).toBeVisible();
    await workflow(page, 'Remove schedule');
    await workflow(page, 'Publish now');
    await expect(badge(page, 'Published')).toBeVisible();

    await page.getByRole('button', { name: 'History' }).click();
    await expect(page.getByRole('dialog')).toContainText('Created by');
    await page.keyboard.press('Escape');

    await workflow(page, 'Archive');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Archive' }).click();
    await expect(badge(page, 'Archived')).toBeVisible();

    await page.goto(`/content/blogs?search=${slug}`);
    await expect(page.locator('tbody tr')).toHaveCount(1);
  });

  test('feed: news needs a source; current affairs goes live after approval', async ({ page }) => {
    await page.goto('/content/feed/new');
    await page.getByRole('combobox', { name: 'Type' }).click();
    await page.getByRole('option', { name: 'News' }).click();
    await page.getByLabel('Category').fill('Kerala');
    await page.getByLabel('Headline').first().fill(`E2E headline ${stamp()}`);
    await page.getByRole('button', { name: 'Create draft' }).click();
    await expect(page.getByText('News needs a source name and link')).toBeVisible();
    await page.getByLabel('Source', { exact: true }).fill('E2E Times');
    await page.getByLabel('Source link').fill('https://example.com/news');
    await page.getByRole('button', { name: 'Create draft' }).click();
    await expect(page).toHaveURL(/\/content\/feed\/[0-9a-f-]{36}$/);
    await workflow(page, 'Send for review');
    await workflow(page, 'Send back');
    await page.getByLabel('What needs fixing').fill('Add a summary');
    await page.getByRole('dialog').getByRole('button', { name: 'Send back' }).click();
    await expect(badge(page, 'Draft')).toBeVisible();
    await workflow(page, 'Archive');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Archive' }).click();
  });

  test('materials: list filters and a note with rich text', async ({ page }) => {
    await page.goto('/content/materials');
    await page.getByRole('combobox', { name: 'Type' }).click();
    await page.getByRole('option', { name: 'Note' }).click();
    await expect(page).toHaveURL(/type=NOTE/);

    await page.goto('/content/materials/new');
    await page.getByRole('combobox', { name: 'Type' }).click();
    await page.getByRole('option', { name: 'Note', exact: true }).click();
    await page.getByLabel('Title').first().fill('E2E note');
    await page.getByRole('textbox', { name: 'Note (en)' }).click();
    await page.keyboard.type('Newton’s first law.');
    await page.getByLabel('Slug').fill(`e2e-note-${stamp()}`);
    await pickChapter(page);
    await page.getByRole('button', { name: 'Create draft' }).click();
    await expect(page).toHaveURL(/\/content\/materials\/[0-9a-f-]{36}$/);
    await expect(page.getByText('Version 1')).toBeVisible();
    await workflow(page, 'Archive');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Archive' }).click();
  });

  test('media library and content tree', async ({ page }) => {
    await page.goto('/content/media');
    await expect(page.getByRole('heading', { name: 'Media library' })).toBeVisible();
    await page.getByRole('combobox', { name: 'Type' }).click();
    await page.getByRole('option', { name: 'PDF' }).click();
    await expect(page).toHaveURL(/type=PDF/);

    await page.goto('/content/exams');
    const first = page.getByRole('region', { name: 'Exams' }).locator('li').first();
    await first.locator('button').first().click();
    const subjects = page.getByRole('region', { name: 'Subjects' }).locator('li');
    await expect(subjects.first()).toBeVisible();
    if ((await subjects.count()) > 1) {
      const name = (await subjects.nth(1).locator('button').first().locator('span').first().textContent())!;
      await subjects.nth(1).getByRole('button', { name: /^More for / }).click();
      await page.getByRole('menuitem', { name: 'Move up' }).click();
      await expect(subjects.nth(0)).toContainText(name);
      await subjects.nth(0).getByRole('button', { name: /^More for / }).click();
      await page.getByRole('menuitem', { name: 'Move down' }).click();
      await expect(subjects.nth(1)).toContainText(name);
    }
    await first.getByRole('button', { name: /^More for / }).click();
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    await expect(page.getByRole('dialog')).toContainText('Edit class or exam');
    await page.keyboard.press('Escape');
  });

  test('questions: review queue, new question in Hindi, duplicates panel', async ({ page }) => {
    await page.goto('/content/questions');
    await page.getByRole('radio', { name: 'Review queue' }).click();
    await expect(page).toHaveURL(/status=REVIEW/);

    await page.goto('/content/questions/new');
    const text = `E2E capital of Kerala ${stamp()}?`;
    await page.locator('#stem-en').fill(text);
    for (const [i, t] of ['Kochi', 'Thiruvananthapuram', 'Kozhikode', 'Thrissur'].entries()) {
      await page.getByLabel(`Option ${'ABCD'[i]} (en)`).fill(t);
    }
    await page.getByRole('checkbox', { name: 'Option B is correct' }).first().click();
    await page.getByRole('tab', { name: /हिन्दी/ }).click();
    await page.locator('#stem-hi').fill('केरल की राजधानी?');
    await page.getByRole('button', { name: 'Create draft' }).click();
    await expect(page.getByText('Add this option in Hindi too').first()).toBeVisible();
    await page.locator('#stem-hi').fill('');
    await page.locator('#tx-exam').click();
    await page.getByRole('option').first().click();
    await page.getByRole('button', { name: 'Create draft' }).click();
    await expect(page).toHaveURL(/\/content\/questions\/[0-9a-f-]{36}$/);

    const id = page.url().split('/').pop();
    await page.goto(`/content/questions/${id}/edit`);
    await expect(page.getByText('Possible duplicates')).toBeVisible();
  });
});
