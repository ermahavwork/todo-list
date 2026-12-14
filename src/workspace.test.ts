import { expect, test } from 'vitest';
import { emptyData, type Data } from './model';
import {
  cellText, createNote, createTable, deleteNote, deleteTable, guessMapping, importTasks,
  parseBackup, parseCsv, tableEdit, tasksToCsv, updateNote,
} from './workspace';

let seq = 0;
const id = () => `w${++seq}`;

const sectionTitles = (data: Data, projectId: string) =>
  data.sections.filter((s) => s.projectId === projectId).map((s) => [s.title, s.taskIds.map((t) => data.tasks[t].title)]);

test('notes: create on top, edit and delete', () => {
  let data = createNote(emptyData(id), id);
  data = createNote(data, id);
  const [newest] = data.notes;
  data = updateNote(data, newest.id, { title: 'Идеи', body: 'Сделать импорт' });
  expect(data.notes[0]).toMatchObject({ title: 'Идеи', body: 'Сделать импорт' });
  data = deleteNote(data, newest.id);
  expect(data.notes).toHaveLength(1);
});

test('tables: add and remove rows and columns, edit cells', () => {
  let data = createTable(emptyData(id), 'Бюджет', ['Статья', 'Сумма'], [['Краска', '4000']], id);
  const tableId = data.tables[0].id;
  data = tableEdit(data, tableId, { type: 'addColumn', name: 'Магазин' });
  data = tableEdit(data, tableId, { type: 'addRow' });
  data = tableEdit(data, tableId, { type: 'setCell', row: 1, column: 0, value: 'Обои' });
  data = tableEdit(data, tableId, { type: 'renameColumn', column: 1, name: 'Цена' });
  expect(data.tables[0]).toMatchObject({
    columns: ['Статья', 'Цена', 'Магазин'],
    rows: [['Краска', '4000', ''], ['Обои', '', '']],
  });
  data = tableEdit(data, tableId, { type: 'deleteColumn', column: 2 });
  data = tableEdit(data, tableId, { type: 'deleteRow', row: 0 });
  expect(data.tables[0]).toMatchObject({ columns: ['Статья', 'Цена'], rows: [['Обои', '']] });
  expect(deleteTable(data, tableId).tables).toEqual([]);
});

test('parseCsv reads comma, semicolon and tab separated text and drops empty lines', () => {
  expect(parseCsv('a,b\n1,"x, y"\n\n')).toEqual([['a', 'b'], ['1', 'x, y']]);
  expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
  expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
});

test('parseCsv keeps an empty first cell and ignores the BOM that Excel writes', () => {
  expect(parseCsv('\tСрок\tСтатус\nЗадача\t20.12.2026\tВ работе\n')).toEqual([['', 'Срок', 'Статус'], ['Задача', '20.12.2026', 'В работе']]);
  expect(parseCsv('\ufeffНазвание,Срок\nA,B')[0]).toEqual(['Название', 'Срок']);
});

test('cellText turns spreadsheet values into text, dates into YYYY-MM-DD', () => {
  expect(cellText(new Date('2026-12-20T00:00:00Z'))).toBe('2026-12-20');
  expect(cellText(3)).toBe('3');
  expect(cellText(null)).toBe('');
  expect(cellText(true)).toBe('да');
});

test('guessMapping recognises Russian and English column names', () => {
  expect(guessMapping(['Задача', 'Описание', 'Срок', 'Приоритет', 'Теги', 'Статус', 'Проект', 'Сумма'])).toEqual({
    title: 0, description: 1, due: 2, priority: 3, labels: 4, section: 5, project: 6,
  });
  expect(guessMapping(['Title', 'Deadline', 'Stage'])).toEqual({ title: 0, due: 1, section: 2 });
});

test('importTasks splits rows into board columns by status and creates missing columns', () => {
  const start = emptyData(id);
  const inbox = start.projects[0].id;
  const rows = [
    ['Купить краску', '20.12.2026', 'высокий', 'магазин, ремонт', 'В работе'],
    ['Заказать замер', '2026-12-21', 'p3', '', 'На согласовании'],
    ['Вывезти мусор', '', '', '', 'Готово'],
    ['', '', '', '', 'Пустая строка'],
  ];
  const { data, count } = importTasks(start, rows, { title: 0, due: 1, priority: 2, labels: 3, section: 4 }, inbox, id);
  expect(count).toBe(3);
  expect(sectionTitles(data, inbox)).toEqual([
    ['К выполнению', []],
    ['В работе', ['Купить краску']],
    ['Готово', ['Вывезти мусор']],
    ['На согласовании', ['Заказать замер']],
  ]);
  const paint = Object.values(data.tasks).find((t) => t.title === 'Купить краску')!;
  expect(paint).toMatchObject({ due: '2026-12-20', priority: 1, labels: ['магазин', 'ремонт'], completed: false });
  expect(Object.values(data.tasks).find((t) => t.title === 'Вывезти мусор')!.completed).toBe(true);
});

test('importTasks puts rows into projects by name, creating new projects', () => {
  const start = emptyData(id);
  const inbox = start.projects[0].id;
  const { data } = importTasks(start, [['Отчёт', 'Работа'], ['Хлеб', 'Входящие']], { title: 0, project: 1 }, inbox, id);
  expect(data.projects.map((p) => p.name)).toEqual(['Входящие', 'Работа']);
  expect(Object.values(data.tasks).map((t) => data.projects.find((p) => p.id === t.projectId)!.name))
    .toEqual(['Работа', 'Входящие']);
});

test('tasksToCsv exports every task and importing it back gives the same tasks', () => {
  const start = emptyData(id);
  const inbox = start.projects[0].id;
  const { data } = importTasks(start, [['Купить, хлеб', '2026-12-20', 'p2', 'магазин', 'Готово']],
    { title: 0, due: 1, priority: 2, labels: 3, section: 4 }, inbox, id);
  const rows = parseCsv(tasksToCsv(data));
  expect(rows[0]).toEqual(['Название', 'Описание', 'Проект', 'Колонка', 'Срок', 'Приоритет', 'Метки', 'Выполнено']);
  expect(rows[1]).toEqual(['Купить, хлеб', '', 'Входящие', 'Готово', '2026-12-20', 'p2', 'магазин', 'да']);
  const back = importTasks(emptyData(id), rows.slice(1), guessMapping(rows[0]), inbox, id).data;
  expect(Object.values(back.tasks)[0]).toMatchObject({ title: 'Купить, хлеб', due: '2026-12-20', priority: 2, completed: true });
});

test('parseBackup accepts a full backup and rejects broken ones', () => {
  const data = createNote(emptyData(id), id);
  const good = JSON.stringify({ ...data, tasks: {} });
  expect(parseBackup(good)?.projects[0].name).toBe('Входящие');
  expect(parseBackup('{oops')).toBeNull();
  expect(parseBackup(JSON.stringify({ ...data, tasks: null }))).toBeNull();
  expect(parseBackup(JSON.stringify({ ...data, projects: [] }))).toBeNull();
  const dangling = { ...data, sections: data.sections.map((s, i) => (i === 0 ? { ...s, taskIds: ['missing'] } : s)) };
  expect(parseBackup(JSON.stringify(dangling))).toBeNull();
  const { notes: _n, tables: _t, ...old } = data;
  expect(parseBackup(JSON.stringify(old))).toMatchObject({ notes: [], tables: [] });
});

test('import: "not done" statuses stay open, "не срочно" is low priority, dates may carry time', () => {
  const start = emptyData(id);
  const inbox = start.projects[0].id;
  const rows = [
    ['A', 'Не выполнено', 'не срочно', '14.12.2026 18:00'],
    ['B', 'Incomplete', 'Несрочная', '2026-12-15T09:30'],
  ];
  const { data } = importTasks(start, rows, { title: 0, section: 1, priority: 2, due: 3 }, inbox, id);
  const [a, b] = Object.values(data.tasks);
  expect([a.completed, b.completed]).toEqual([false, false]);
  expect([a.priority, b.priority]).toEqual([3, 3]);
  expect([a.due, b.due]).toEqual(['2026-12-14', '2026-12-15']);
});

test('tasksToCsv neutralises spreadsheet formulas', () => {
  const start = emptyData(id);
  const { data } = importTasks(start, [['=HYPERLINK("http://x")']], { title: 0 }, start.projects[0].id, id);
  expect(tasksToCsv(data)).toContain(`"'=HYPERLINK(""http://x"")"`);
});

test('import keeps the time from "14.12.2026 18:00" and export writes it back', () => {
  const start = emptyData(id);
  const { data } = importTasks(start, [['Созвон', '14.12.2026 18:00']], { title: 0, due: 1 }, start.projects[0].id, id);
  expect(Object.values(data.tasks)[0]).toMatchObject({ due: '2026-12-14', time: '18:00' });
  expect(parseCsv(tasksToCsv(data))[1][4]).toBe('2026-12-14 18:00');
});
