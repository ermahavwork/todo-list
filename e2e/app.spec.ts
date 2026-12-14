import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Навигация' });
const openProject = (page: Page, name: RegExp) => sidebar(page).getByRole('link', { name }).click();
const column = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

async function quickAdd(page: Page, text: string) {
  await page.keyboard.press('q');
  await page.getByLabel('Название задачи').fill(text);
  await page.getByLabel('Название задачи').press('Enter');
  await page.keyboard.press('Escape');
}

test('creates a task with quick add: date, priority, project and label come from the text', async ({ page }) => {
  await quickAdd(page, 'Купить молоко завтра p1 #ремонтквартиры @магазин');
  await openProject(page, /Ремонт квартиры/);
  const row = page.locator('.task-row', { hasText: 'Купить молоко' });
  await expect(row).toContainText('Завтра');
  await expect(row).toContainText('@магазин');
  await expect(row.getByRole('checkbox')).toHaveClass(/p1/);
  await expect(page.getByText('Купить молоко завтра')).toHaveCount(0);
});

test('ignores an empty task title', async ({ page }) => {
  await openProject(page, /Входящие/);
  await expect(page.locator('.task-row')).toHaveCount(2); // two example tasks in a fresh browser
  await page.locator('.add-inline').first().click();
  await page.getByLabel('Название задачи').fill('   ');
  await expect(page.locator('.add-form').getByRole('button', { name: 'Добавить задачу' })).toBeDisabled();
  await page.getByLabel('Название задачи').press('Enter');
  await expect(page.locator('.task-row')).toHaveCount(2);
});

test('marks a task as done and back; done tasks move to the "Готово" column', async ({ page }) => {
  await openProject(page, /Ремонт квартиры/);
  await page.getByRole('checkbox', { name: 'Выбрать обои в спальню' }).click();
  await expect(page.locator('.task-row', { hasText: 'Выбрать обои' })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Доска' }).click();
  await expect(column(page, 'Готово')).toContainText('Выбрать обои в спальню');
  await column(page, 'Готово').getByRole('checkbox', { name: 'Выбрать обои в спальню' }).click();
  await expect(column(page, 'К выполнению')).toContainText('Выбрать обои в спальню');
});

test('deletes a task and can undo it', async ({ page }) => {
  await openProject(page, /Ремонт квартиры/);
  await page.getByRole('button', { name: 'Удалить «Заказать замер окон»', exact: true }).click();
  await expect(page.getByText('Заказать замер окон', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Отменить' }).click();
  await expect(page.getByText('Заказать замер окон', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Удалить «Заказать замер окон»', exact: true }).click();
  await page.reload();
  await expect(page.getByText('Заказать замер окон', { exact: true })).toHaveCount(0);
});

test('keeps tasks, their state, notes, tables and theme after reload', async ({ page }) => {
  await quickAdd(page, 'Проверить сохранение #входящие');
  await openProject(page, /Входящие/);
  await page.getByRole('checkbox', { name: 'Позвонить в банк насчёт карты' }).click();
  await sidebar(page).getByRole('radio', { name: 'Тёмная тема' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByText('Проверить сохранение')).toBeVisible();
  await page.getByLabel(/Выполненные/).check();
  await expect(page.getByRole('checkbox', { name: 'Позвонить в банк насчёт карты' })).toHaveAttribute('aria-checked', 'true');
});

test('drags a task between board columns; dropping on "Готово" completes it', async ({ page }) => {
  await openProject(page, /Ремонт квартиры/);
  await page.getByRole('radio', { name: 'Доска' }).click();
  const card = column(page, 'К выполнению').locator('.card', { hasText: 'Заказать замер окон' });
  const target = column(page, 'Готово').locator('.drop-zone');
  const from = (await card.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + from.height / 2, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height + 10, { steps: 20 });
  await page.mouse.up();
  await expect(column(page, 'Готово')).toContainText('Заказать замер окон');
  await expect(column(page, 'Готово').getByRole('checkbox', { name: 'Заказать замер окон' })).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await expect(column(page, 'Готово')).toContainText('Заказать замер окон');
});

test('edits a task in the side panel: title, priority, label, subtasks', async ({ page }) => {
  await openProject(page, /Ремонт квартиры/);
  await page.getByText('Покрасить стены в коридоре').click();
  const panel = page.getByRole('dialog', { name: 'Задача' });
  await panel.getByLabel('Название').fill('Покрасить стены и потолок');
  await panel.getByLabel('Название').press('Enter');
  await panel.getByRole('radio', { name: 'P1' }).click();
  await panel.getByLabel('Новая метка').fill('краска');
  await panel.getByLabel('Новая метка').press('Enter');
  await panel.getByLabel('Новая подзадача').fill('Второй слой');
  await panel.getByLabel('Новая подзадача').press('Enter');
  await panel.getByRole('checkbox', { name: 'Заклеить плинтусы' }).check();
  await expect(panel).toContainText('2 из 4');
  await page.keyboard.press('Escape');
  const row = page.locator('.task-row', { hasText: 'Покрасить стены и потолок' });
  await expect(row).toContainText('2/4');
  await expect(row).toContainText('@краска');
});

test('adds a board column and renames it', async ({ page }) => {
  await openProject(page, /Ремонт квартиры/);
  await page.getByRole('radio', { name: 'Доска' }).click();
  await page.getByRole('button', { name: 'Добавить колонку' }).click();
  await page.getByLabel('Название колонки').fill('Проверка');
  await page.getByLabel('Название колонки').press('Enter');
  await expect(column(page, 'Проверка')).toBeVisible();
  await column(page, 'Проверка').getByRole('button', { name: 'Добавить задачу' }).click();
  await page.getByLabel('Название задачи').fill('Принять работу');
  await page.getByLabel('Название задачи').press('Enter');
  await expect(column(page, 'Проверка')).toContainText('Принять работу');
});

test('notes: create, edit and keep after reload', async ({ page }) => {
  await sidebar(page).getByRole('link', { name: /Заметки/ }).click();
  await page.getByRole('button', { name: 'Новая заметка' }).click();
  await page.getByLabel('Заголовок заметки').fill('Список покупок');
  await page.getByLabel('Текст заметки').fill('Хлеб, молоко');
  await page.reload();
  await expect(page.locator('.note-item', { hasText: 'Список покупок' })).toContainText('Хлеб, молоко');
});

test('tables: edit cells, add a row and turn rows into tasks', async ({ page }) => {
  await sidebar(page).getByRole('link', { name: /Таблицы/ }).click();
  await page.getByText('Смета на ремонт').click();
  await page.getByRole('button', { name: 'Добавить строку' }).click();
  await page.getByLabel('Строка 4, Статья').fill('Плинтус');
  await page.getByLabel('Строка 4, Статус').fill('Заказать');
  await page.reload();
  await expect(page.getByLabel('Строка 4, Статья')).toHaveValue('Плинтус');

  await page.getByRole('button', { name: 'Сделать задачи из строк' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Поле для колонки 4').selectOption('section');
  await dialog.getByLabel('Проект для задач').selectOption({ label: 'Ремонт квартиры' });
  await dialog.getByRole('button', { name: 'Загрузить задачи: 4' }).click();
  await expect(column(page, 'Заказать')).toContainText('Плинтус');
  await expect(column(page, 'Выбираю')).toContainText('Обои в спальню');
});

test('imports a CSV file and splits tasks by project and column', async ({ page }) => {
  await sidebar(page).getByRole('link', { name: /Импорт и экспорт/ }).click();
  await page.getByLabel('Файл CSV или Excel').setInputFiles('e2e/fixtures/tasks.csv');
  await page.getByRole('dialog').getByRole('button', { name: 'Загрузить задачи: 2' }).click();
  await expect(page.getByLabel('Название проекта')).toHaveValue('Дача');
  await expect(column(page, 'В работе')).toContainText('Купить краску');
  await expect(column(page, 'На согласовании')).toContainText('Полить сад');
});

test('imports an Excel file with dates, priorities and statuses', async ({ page }) => {
  await sidebar(page).getByRole('link', { name: /Импорт и экспорт/ }).click();
  await page.getByLabel('Файл CSV или Excel').setInputFiles('e2e/fixtures/tasks.xlsx');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Поле для колонки 2')).toHaveValue('due');
  await dialog.getByRole('button', { name: 'Загрузить задачи: 3' }).click();
  await expect(column(page, 'На согласовании')).toContainText('Согласовать бюджет');
  await expect(column(page, 'Готово').getByRole('checkbox', { name: 'Отправить счёт' })).toHaveAttribute('aria-checked', 'true');
  await column(page, 'На согласовании').getByText('Согласовать бюджет').click();
  // 22.12.2026 is a Tuesday: shown as a weekday name within a week from now, otherwise as a date
  await expect(page.getByRole('dialog', { name: 'Задача' }).getByRole('button', { name: /^Срок: (22 дек\.|Вторник)/ })).toBeVisible();
});

test('shows task text as text, not HTML', async ({ page }) => {
  await quickAdd(page, '<img src=x onerror="window.hacked=1">');
  await openProject(page, /Входящие/);
  await expect(page.locator('.task-row').last()).toContainText('<img src=x');
  expect(await page.evaluate(() => (window as unknown as { hacked?: number }).hacked)).toBeUndefined();
});

test('imports tasks saved by the first version of the site', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('todo-list.tasks', JSON.stringify([
      { id: 'a', title: 'Задача из первой версии', completed: false },
      { id: 'b', title: 'Сделанная в первой версии', completed: true },
    ]));
  });
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await openProject(page, /Входящие/);
  await expect(page.getByText('Задача из первой версии')).toBeVisible();
  await page.getByRole('radio', { name: 'Доска' }).click();
  await expect(column(page, 'Готово')).toContainText('Сделанная в первой версии');
});

test('closing the task panel with Escape keeps what was typed', async ({ page }) => {
  await openProject(page, /Ремонт квартиры/);
  await page.getByText('Выбрать обои в спальню').click();
  await page.getByRole('dialog', { name: 'Задача' }).getByLabel('Описание').fill('Светлые, без рисунка');
  await page.keyboard.press('Escape');
  await page.getByText('Выбрать обои в спальню').click();
  await expect(page.getByRole('dialog', { name: 'Задача' }).getByLabel('Описание')).toHaveValue('Светлые, без рисунка');
});

test('quick add survives words like "constructor"', async ({ page }) => {
  await quickAdd(page, 'Собрать constructor');
  await openProject(page, /Входящие/);
  await expect(page.getByText('Собрать constructor')).toBeVisible();
});

test('picks a date and time from the calendar popup in the task panel', async ({ page }) => {
  await openProject(page, /Ремонт квартиры/);
  await page.getByText('Выбрать обои в спальню').click();
  const panel = page.getByRole('dialog', { name: 'Задача' });
  await panel.getByRole('button', { name: 'Выбрать срок' }).click();
  const picker = page.getByRole('dialog', { name: 'Выбор срока' });
  await picker.getByRole('button', { name: 'Следующий месяц' }).click();
  await picker.locator('.mini-day:not(.other)', { hasText: /^10$/ }).click();
  await picker.getByRole('button', { name: '15:00' }).click();
  await picker.getByRole('button', { name: 'Готово' }).click();
  await expect(panel.getByRole('button', { name: /Срок: 10 .* 15:00/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.task-row', { hasText: 'Выбрать обои' })).toContainText('15:00');
});

test('calendar: quick add with time shows in the week planner; drag moves a task to another day', async ({ page }) => {
  await quickAdd(page, 'Созвон с прорабом завтра в 15:00');
  await sidebar(page).getByRole('link', { name: /Календарь/ }).click();
  await page.getByRole('radio', { name: 'Неделя' }).click();
  const tomorrow = new Date(Date.now() + 86_400_000);
  const today = new Date();
  // the planner shows the current week; tomorrow may fall into the next one
  if (today.getDay() === 0) await page.getByRole('button', { name: 'Вперёд' }).click();
  await expect(page.locator('.slot', { hasText: 'Созвон с прорабом' })).toHaveAttribute('aria-label', /15:00/);

  await page.getByRole('radio', { name: 'Месяц' }).click();
  if (tomorrow.getMonth() !== today.getMonth()) await page.getByRole('button', { name: 'Вперёд' }).click();
  const chip = page.locator('.chip-task', { hasText: 'Созвон с прорабом' });
  const cells = page.locator('.day-cell:not(.other)');
  const target = cells.nth(tomorrow.getDate() === 1 ? 2 : 0);
  const from = (await chip.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + 10, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + from.height / 2, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 20 });
  await page.mouse.up();
  await expect(target.locator('.chip-task', { hasText: 'Созвон' })).toHaveCount(1); // after the drop animation
  await expect(target.locator('.chip-task', { hasText: 'Созвон' })).toContainText('15:00');
});

test('calendar: clicking a day opens quick add for that date', async ({ page }) => {
  await sidebar(page).getByRole('link', { name: /Календарь/ }).click();
  await page.locator('.day-cell:not(.other)').nth(19).click();
  await page.getByLabel('Название задачи').fill('Оплатить интернет');
  await page.getByLabel('Название задачи').press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.locator('.day-cell:not(.other)').nth(19)).toContainText('Оплатить интернет');
});
