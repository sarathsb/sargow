import { expect, type Page, test } from '@playwright/test';

const stamp = () => Date.now().toString(36);
const badge = (page: Page, text: string) => page.locator('[data-slot="badge"]', { hasText: new RegExp(`^${text}$`) });
const step = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

async function archive(page: Page) {
  await step(page, 'Archive');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Archive' }).click();
  await expect(badge(page, 'Archived')).toBeVisible();
}

test.describe('P3 assessments, leaderboards and courses', () => {
  test('quiz: build by rules, review, publish, lock, results, duplicate', async ({ page }) => {
    await page.goto('/assessments/quizzes/new');
    await page.locator('#atitle-en').fill('E2E chapter quiz');
    await page.getByLabel('Slug').fill(`e2e-quiz-${stamp()}`);
    await page.getByLabel('Negative mark per wrong answer').fill('0.25');
    await page.locator('#tx-exam').click();
    await page.getByRole('option', { name: 'LDC', exact: true }).click();
    await page.getByRole('button', { name: 'Create quiz' }).click();
    await expect(page).toHaveURL(/\/assessments\/quizzes\/[0-9a-f-]{36}\?tab=questions/);

    await page.getByRole('button', { name: 'Pick by rules' }).click();
    await page.getByLabel('Rule 1 count').fill('3');
    await page.getByRole('button', { name: 'Pick questions' }).click();
    await expect(page.getByText(/Picked 3 questions/)).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Add 3' }).click();
    await page.getByRole('button', { name: 'Save questions' }).click();
    await expect(page.getByText(/^3 questions · 3 marks · −0.25/)).toBeVisible();

    await step(page, 'Send for review');
    await step(page, 'Approve');
    await step(page, 'Publish now');
    await expect(badge(page, 'Published')).toBeVisible();
    await expect(page.getByText('Unpublish this test before changing its questions.')).toBeVisible();

    await page.getByRole('tab', { name: 'Results' }).click();
    await expect(page.getByText('No finished attempts yet')).toBeVisible();
    await page.getByRole('tab', { name: 'Question analytics' }).click();

    await page.getByRole('button', { name: 'Duplicate' }).click();
    await expect(page).toHaveURL(/tab=settings/);
    await expect(badge(page, 'Draft')).toBeVisible();
    await archive(page);

    await page.goto('/assessments/quizzes?search=e2e-quiz');
    await page.locator('tbody tr').filter({ hasText: 'Published' }).first().getByRole('link').click();
    await expect(page).toHaveURL(/\/assessments\/quizzes\/[0-9a-f-]{36}/);
    await archive(page);
  });

  test('mock test needs an exam and a time limit', async ({ page }) => {
    await page.goto('/assessments/mocks/new');
    await page.locator('#atitle-en').fill('E2E mock');
    await page.getByLabel('Slug').fill(`e2e-mock-${stamp()}`);
    await page.getByRole('button', { name: 'Create mock test' }).click();
    await expect(page.locator('p.text-destructive', { hasText: 'Choose the exam' })).toBeVisible();
    await expect(page.getByText('A mock test needs a time limit')).toBeVisible();
  });

  test('leaderboards: switch period and recompute', async ({ page }) => {
    await page.goto('/leaderboard');
    await page.getByRole('radio', { name: 'All time' }).click();
    await page.getByRole('button', { name: 'Recompute now' }).click();
    await expect(page.getByText(/Recomputed: \d+ learners ranked/)).toBeVisible();
  });

  test('course: details, outline with a quiz lesson, cohort, enrol and cancel', async ({ page }) => {
    await page.goto('/courses/new');
    await page.locator('#ctitle-en').fill('E2E crash course');
    await page.getByLabel('Slug').fill(`e2e-course-${stamp()}`);
    await page.getByLabel(/Price on its own/).fill('499');
    await page.getByRole('button', { name: 'Create draft' }).click();
    await expect(page).toHaveURL(/\/courses\/[0-9a-f-]{36}\?tab=outline/);

    await page.getByRole('button', { name: 'Module', exact: true }).click();
    await page.getByRole('button', { name: 'Lesson', exact: true }).click();
    await page.getByRole('combobox', { name: 'Lesson type' }).click();
    await page.getByRole('option', { name: 'Quiz' }).click();
    await page.getByLabel('Find content').click();
    await page.getByRole('listbox', { name: 'Matching content' }).getByRole('option').first().dispatchEvent('mousedown');
    await page.getByRole('button', { name: 'Save outline' }).click();
    await expect(page.getByText('Outline saved')).toBeVisible();

    await page.getByRole('tab', { name: 'Cohorts' }).click();
    await page.getByRole('button', { name: 'Cohort', exact: true }).click();
    await page.getByLabel('Name').fill('E2E batch');
    await page.getByLabel('Starts').fill('2027-01-05');
    await page.getByLabel('Ends').fill('2027-02-05');
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('cell', { name: 'E2E batch' })).toBeVisible();

    await page.getByRole('tab', { name: 'Enrolments' }).click();
    await page.getByLabel('Enrol a learner by email').fill('student@sargow.local');
    await page.getByRole('button', { name: 'Enrol', exact: true }).click();
    await expect(page.getByRole('cell', { name: 'Demo Student' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel enrolment' }).click();
    await expect(badge(page, 'cancelled')).toBeVisible();

    await archive(page);
  });
});
