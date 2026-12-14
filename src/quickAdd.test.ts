import { expect, test } from 'vitest';
import { parseQuickAdd } from './quickAdd';

const TODAY = '2026-12-14'; // понедельник
const projects = [
  { id: 'inbox', name: 'Входящие', color: '#888' },
  { id: 'home', name: 'Дом', color: '#888' },
  { id: 'repair', name: 'Ремонт квартиры', color: '#888' },
];

test('plain text stays as the title', () => {
  expect(parseQuickAdd('Купить молоко', projects, TODAY)).toEqual({
    title: 'Купить молоко', due: null, time: null, priority: null, projectId: null, labels: [],
  });
});

test('picks date words, priority, project and labels out of the text', () => {
  expect(parseQuickAdd('Купить молоко завтра p1 #дом @магазин', projects, TODAY)).toEqual({
    title: 'Купить молоко', due: '2026-12-15', time: null, priority: 1, projectId: 'home', labels: ['магазин'],
  });
});

test('project names with spaces match without spaces', () => {
  expect(parseQuickAdd('Обои #ремонтквартиры', projects, TODAY).projectId).toBe('repair');
  expect(parseQuickAdd('Обои #нет', projects, TODAY)).toMatchObject({ title: 'Обои #нет', projectId: null });
});

test('understands today, day after tomorrow, weekdays and dd.mm dates', () => {
  expect(parseQuickAdd('a сегодня', projects, TODAY).due).toBe('2026-12-14');
  expect(parseQuickAdd('a послезавтра', projects, TODAY).due).toBe('2026-12-16');
  expect(parseQuickAdd('a в пятницу', projects, TODAY).due).toBe('2026-12-18');
  expect(parseQuickAdd('a пн', projects, TODAY).due).toBe('2026-12-21');
  expect(parseQuickAdd('a 05.01', projects, TODAY).due).toBe('2027-01-05');
  expect(parseQuickAdd('a 20.12', projects, TODAY).due).toBe('2026-12-20');
  expect(parseQuickAdd('a 31.02', projects, TODAY)).toMatchObject({ title: 'a 31.02', due: null });
});

test('a title made only of tokens keeps the text as is', () => {
  expect(parseQuickAdd('завтра', projects, TODAY)).toMatchObject({ title: 'завтра', due: null });
});

test('words that look like object properties are plain text', () => {
  expect(parseQuickAdd('Собрать constructor', projects, TODAY)).toMatchObject({ title: 'Собрать constructor', due: null });
  expect(parseQuickAdd('a __proto__ toString', projects, TODAY).due).toBeNull();
});

test('understands time: "в 15:00", "9:30", and keeps it with the date', () => {
  expect(parseQuickAdd('Созвон завтра в 15:00', projects, TODAY)).toMatchObject({ title: 'Созвон', due: '2026-12-15', time: '15:00' });
  expect(parseQuickAdd('Зарядка 9:30', projects, TODAY)).toMatchObject({ title: 'Зарядка', due: '2026-12-14', time: '09:30' });
  expect(parseQuickAdd('Счёт 25:00', projects, TODAY)).toMatchObject({ title: 'Счёт 25:00', time: null });
});
