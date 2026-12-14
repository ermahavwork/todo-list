import { describe, expect, test } from 'vitest';
import {
  addDays, addSection, addTask, applyBoard, createProject, deleteProject, deleteSection,
  deleteTask, emptyData, formatDue, migrateLegacy, moveTaskToProject, restoreTask, searchTasks,
  todayTasks, toggleTask, upcomingTasks, updateTask, type Data,
} from './model';

const TODAY = '2026-12-14';
let seq = 0;
const id = () => `id${++seq}`;

function setup() {
  let data = emptyData(id);
  const inbox = data.projects[0];
  data = addTask(data, { title: 'Первая', projectId: inbox.id }, id);
  data = addTask(data, { title: 'Вторая', projectId: inbox.id, priority: 1, due: TODAY }, id);
  return { data, inbox };
}

const sectionsOf = (data: Data, projectId: string) => data.sections.filter((s) => s.projectId === projectId);
const titles = (data: Data, ids: string[]) => ids.map((i) => data.tasks[i].title);

describe('projects and sections', () => {
  test('a new project gets three board columns, the last one is "done"', () => {
    const data = createProject(emptyData(id), 'Ремонт', '#e5484d', id);
    const project = data.projects[1];
    expect(sectionsOf(data, project.id).map((s) => [s.title, s.done])).toEqual([
      ['К выполнению', false], ['В работе', false], ['Готово', true],
    ]);
  });

  test('deleting a project removes its sections and tasks, inbox cannot be deleted', () => {
    let data = createProject(emptyData(id), 'Ремонт', '#e5484d', id);
    const project = data.projects[1];
    data = addTask(data, { title: 'Купить краску', projectId: project.id }, id);
    data = deleteProject(data, project.id);
    expect(data.projects).toHaveLength(1);
    expect(Object.keys(data.tasks)).toHaveLength(0);
    expect(deleteProject(data, data.projects[0].id)).toBe(data);
  });

  test('deleting a section moves its tasks to the first remaining section', () => {
    const { data: start, inbox } = setup();
    let data = addSection(start, inbox.id, 'Позже', id);
    const [first, , , later] = sectionsOf(data, inbox.id);
    data = addTask(data, { title: 'Потом', projectId: inbox.id, sectionId: later.id }, id);
    data = deleteSection(data, later.id);
    const target = data.sections.find((s) => s.id === first.id)!;
    expect(titles(data, target.taskIds)).toEqual(['Первая', 'Вторая', 'Потом']);
  });
});

describe('tasks', () => {
  test('addTask trims the title, ignores empty titles and puts the task in the first open column', () => {
    const { data, inbox } = setup();
    expect(addTask(data, { title: '   ', projectId: inbox.id }, id)).toBe(data);
    const next = addTask(data, { title: '  Позвонить  ', projectId: inbox.id }, id);
    const first = sectionsOf(next, inbox.id)[0];
    expect(titles(next, first.taskIds)).toEqual(['Первая', 'Вторая', 'Позвонить']);
  });

  test('toggleTask completes the task and moves it to the done column, and back', () => {
    const { data: start, inbox } = setup();
    const taskId = sectionsOf(start, inbox.id)[0].taskIds[0];
    let data = toggleTask(start, taskId);
    const [todo, , done] = sectionsOf(data, inbox.id);
    expect(data.tasks[taskId].completed).toBe(true);
    expect(done.taskIds).toEqual([taskId]);
    expect(todo.taskIds).not.toContain(taskId);
    data = toggleTask(data, taskId);
    expect(data.tasks[taskId].completed).toBe(false);
    expect(sectionsOf(data, inbox.id)[0].taskIds).toContain(taskId);
  });

  test('applyBoard reorders tasks and dropping into the done column completes the task', () => {
    const { data: start, inbox } = setup();
    const [todo, doing, done] = sectionsOf(start, inbox.id);
    const [a, b] = todo.taskIds;
    const data = applyBoard(start, { [todo.id]: [], [doing.id]: [b], [done.id]: [a] });
    expect(data.tasks[a].completed).toBe(true);
    expect(data.tasks[b].completed).toBe(false);
    expect(data.sections.find((s) => s.id === doing.id)!.taskIds).toEqual([b]);
  });

  test('deleteTask removes the task and restoreTask puts it back at the same place', () => {
    const { data: start, inbox } = setup();
    const section = sectionsOf(start, inbox.id)[0];
    const taskId = section.taskIds[0];
    const { data, removed } = deleteTask(start, taskId);
    expect(data.tasks[taskId]).toBeUndefined();
    const restored = restoreTask(data, removed!);
    expect(sectionsOf(restored, inbox.id)[0].taskIds).toEqual(section.taskIds);
  });

  test('updateTask changes fields, moveTaskToProject moves the task to another project', () => {
    const { data: start, inbox } = setup();
    let data = createProject(start, 'Работа', '#3e7bfa', id);
    const work = data.projects[1];
    const taskId = sectionsOf(data, inbox.id)[0].taskIds[0];
    data = updateTask(data, taskId, { title: 'Отчёт', labels: ['срочно'] });
    data = moveTaskToProject(data, taskId, work.id);
    expect(data.tasks[taskId]).toMatchObject({ title: 'Отчёт', labels: ['срочно'], projectId: work.id });
    expect(sectionsOf(data, work.id)[0].taskIds).toEqual([taskId]);
    expect(sectionsOf(data, inbox.id)[0].taskIds).not.toContain(taskId);
  });
});

describe('views', () => {
  test('todayTasks returns overdue and today open tasks sorted by priority', () => {
    let { data, inbox } = setup();
    data = addTask(data, { title: 'Просрочена', projectId: inbox.id, priority: 4, due: '2026-12-10' }, id);
    data = addTask(data, { title: 'Завтра', projectId: inbox.id, due: '2026-12-15' }, id);
    expect(todayTasks(data, TODAY).map((t) => t.title)).toEqual(['Вторая', 'Просрочена']);
  });

  test('upcomingTasks groups open tasks by date for the next days', () => {
    let { data, inbox } = setup();
    data = addTask(data, { title: 'Завтра', projectId: inbox.id, due: '2026-12-15' }, id);
    const days = upcomingTasks(data, TODAY, 7);
    expect(days).toHaveLength(7);
    expect(days[0].tasks.map((t) => t.title)).toEqual(['Вторая']);
    expect(days[1].tasks.map((t) => t.title)).toEqual(['Завтра']);
  });

  test('searchTasks matches title, description and labels case-insensitively', () => {
    let { data, inbox } = setup();
    data = addTask(data, { title: 'Купить', projectId: inbox.id, description: 'Молоко', labels: ['магазин'] }, id);
    expect(searchTasks(data, 'молоко').map((t) => t.title)).toEqual(['Купить']);
    expect(searchTasks(data, 'МАГАЗ').map((t) => t.title)).toEqual(['Купить']);
  });

  test('formatDue names near days and marks overdue dates', () => {
    expect(formatDue(TODAY, TODAY)).toEqual({ text: 'Сегодня', tone: 'today' });
    expect(formatDue(addDays(TODAY, 1), TODAY)).toEqual({ text: 'Завтра', tone: 'soon' });
    expect(formatDue('2026-12-10', TODAY)).toEqual({ text: '10 дек.', tone: 'overdue' });
  });
});

test('migrateLegacy imports tasks saved by the first version of the site', () => {
  const legacy = JSON.stringify([
    { id: 'a', title: 'Старая', completed: false },
    { id: 'b', title: 'Сделана', completed: true },
    { broken: true },
  ]);
  const data = migrateLegacy(emptyData(id), legacy, id);
  const [todo, , done] = data.sections;
  expect(titles(data, todo.taskIds)).toEqual(['Старая']);
  expect(titles(data, done.taskIds)).toEqual(['Сделана']);
  expect(migrateLegacy(emptyData(id), '{oops', id).tasks).toEqual({});
});

describe('deleting columns keeps completion state', () => {
  test('deleting "done" keeps its tasks completed', () => {
    const { data: start, inbox } = setup();
    const [todo, , done] = sectionsOf(start, inbox.id);
    const taskId = todo.taskIds[0];
    const data = deleteSection(toggleTask(start, taskId), done.id);
    expect(data.tasks[taskId].completed).toBe(true);
  });

  test('the last open column cannot be deleted, so open tasks never turn completed', () => {
    const { data: start, inbox } = setup();
    const [todo, doing] = sectionsOf(start, inbox.id);
    const data = deleteSection(start, doing.id);
    expect(deleteSection(data, todo.id)).toBe(data);
    expect(Object.values(data.tasks).every((t) => !t.completed)).toBe(true);
  });
});
