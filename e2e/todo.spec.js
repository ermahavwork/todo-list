import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

async function addTask(page, title) {
  await page.getByPlaceholder('Что нужно сделать?').fill(title);
  await page.getByPlaceholder('Что нужно сделать?').press('Enter');
}

const tasks = (page) => page.locator('.tasks li');

test('creates tasks and ignores empty input', async ({ page }) => {
  await expect(page.getByPlaceholder('Что нужно сделать?')).toBeFocused();
  await addTask(page, '  Купить хлеб  ');
  await page.getByPlaceholder('Что нужно сделать?').fill('Позвонить маме');
  await page.getByRole('button', { name: 'Добавить' }).click();
  await addTask(page, '   ');
  await expect(tasks(page)).toHaveText(['Купить хлеб×', 'Позвонить маме×']);
  await expect(page.getByPlaceholder('Что нужно сделать?')).toHaveValue('');
  await expect(page.locator('.count')).toHaveText('Осталось 2 задачи');
});

test('marks a task as done and back', async ({ page }) => {
  await addTask(page, 'Купить хлеб');
  const checkbox = page.getByRole('checkbox', { name: 'Купить хлеб' });
  await checkbox.check();
  await expect(tasks(page).first()).toHaveClass(/done/);
  await expect(page.locator('.count')).toHaveText('Осталось 0 задач');
  await checkbox.uncheck();
  await expect(tasks(page).first()).not.toHaveClass(/done/);
});

test('deletes a task and clears completed', async ({ page }) => {
  await addTask(page, 'Первая');
  await addTask(page, 'Вторая');
  await addTask(page, 'Третья');
  await page.getByRole('button', { name: 'Удалить «Первая»' }).click();
  await page.getByRole('checkbox', { name: 'Вторая' }).check();
  await page.getByRole('button', { name: 'Удалить выполненные' }).click();
  await expect(tasks(page)).toHaveText(['Третья×']);
  await page.getByRole('button', { name: 'Удалить «Третья»' }).click();
  await expect(page.locator('.empty')).toHaveText('Задач пока нет. Напишите первую в поле выше.');
});

test('keeps tasks and their state after reload', async ({ page }) => {
  await addTask(page, 'Купить хлеб');
  await addTask(page, 'Позвонить маме');
  await page.getByRole('checkbox', { name: 'Купить хлеб' }).check();
  await page.reload();
  await expect(tasks(page)).toHaveText(['Купить хлеб×', 'Позвонить маме×']);
  await expect(page.getByRole('checkbox', { name: 'Купить хлеб' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Позвонить маме' })).not.toBeChecked();
});

test('edits a task by double click, Escape cancels, empty text deletes', async ({ page }) => {
  await addTask(page, 'Купить хлеб');
  await page.getByText('Купить хлеб').dblclick();
  await page.getByLabel('Текст задачи').fill('Купить молоко');
  await page.getByLabel('Текст задачи').press('Enter');
  await expect(tasks(page)).toHaveText(['Купить молоко×']);

  await page.getByText('Купить молоко').dblclick();
  await page.getByLabel('Текст задачи').fill('Не сохранять');
  await page.getByLabel('Текст задачи').press('Escape');
  await expect(tasks(page)).toHaveText(['Купить молоко×']);

  await page.getByText('Купить молоко').dblclick();
  await page.getByLabel('Текст задачи').fill('');
  await page.getByLabel('Текст задачи').press('Enter');
  await expect(tasks(page)).toHaveCount(0);
});

test('filters by status and keeps the filter on reload', async ({ page }) => {
  await addTask(page, 'Активная');
  await addTask(page, 'Готовая');
  await page.getByRole('checkbox', { name: 'Готовая' }).check();
  await page.getByRole('link', { name: 'Активные' }).click();
  await expect(tasks(page)).toHaveText(['Активная×']);
  await page.reload();
  await expect(tasks(page)).toHaveText(['Активная×']);
  await page.getByRole('link', { name: 'Выполненные' }).click();
  await expect(tasks(page)).toHaveText(['Готовая×']);
});

test('shows task text as text, not HTML', async ({ page }) => {
  await addTask(page, '<img src=x onerror="window.hacked=1">');
  await expect(tasks(page).first()).toContainText('<img src=x');
  expect(await page.evaluate(() => window.hacked)).toBeUndefined();
});
