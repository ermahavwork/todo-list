// Data model and every change to it, as pure functions. The store only wraps them.

export type Priority = 1 | 2 | 3 | 4;

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  projectId: string;
  priority: Priority;
  due: string | null; // YYYY-MM-DD
  time?: string | null; // HH:MM, only together with a date
  labels: string[];
  subtasks: Subtask[];
  completed: boolean;
  createdAt: number;
}

export interface Section {
  id: string;
  projectId: string;
  title: string;
  done: boolean; // tasks in this column are completed
  taskIds: string[];
}

export interface Project {
  id: string;
  name: string;
  color: string;
  inbox?: boolean;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  updatedAt: number;
}

export interface Table {
  id: string;
  name: string;
  columns: string[];
  rows: string[][];
  updatedAt: number;
}

export interface Data {
  projects: Project[];
  sections: Section[];
  tasks: Record<string, Task>;
  notes: Note[];
  tables: Table[];
}

export interface NewTask {
  title: string;
  projectId: string;
  sectionId?: string;
  description?: string;
  priority?: Priority;
  due?: string | null;
  time?: string | null;
  labels?: string[];
}

export interface RemovedTask {
  task: Task;
  sectionId: string;
  index: number;
}

type IdFn = () => string;

const DEFAULT_SECTIONS: [string, boolean][] = [['К выполнению', false], ['В работе', false], ['Готово', true]];

function sectionsFor(projectId: string, id: IdFn): Section[] {
  return DEFAULT_SECTIONS.map(([title, done]) => ({ id: id(), projectId, title, done, taskIds: [] }));
}

export function emptyData(id: IdFn): Data {
  const inbox: Project = { id: id(), name: 'Входящие', color: '#8a8a85', inbox: true };
  return { projects: [inbox], sections: sectionsFor(inbox.id, id), tasks: {}, notes: [], tables: [] };
}

const projectSections = (data: Data, projectId: string) => data.sections.filter((s) => s.projectId === projectId);
const sectionOf = (data: Data, taskId: string) => data.sections.find((s) => s.taskIds.includes(taskId));

export function openSection(data: Data, projectId: string): Section {
  const sections = projectSections(data, projectId);
  return sections.find((s) => !s.done) ?? sections[0];
}

// In projects with a "done" column the column decides whether a task is completed.
function completedIn(data: Data, section: Section, current: boolean): boolean {
  return projectSections(data, section.projectId).some((s) => s.done) ? section.done : current;
}

function withTaskIn(data: Data, taskId: string, target: Section, index = target.taskIds.length): Data {
  const sections = data.sections.map((s) => {
    const ids = s.taskIds.filter((t) => t !== taskId);
    if (s.id === target.id) ids.splice(index, 0, taskId);
    return ids.length === s.taskIds.length && s.id !== target.id ? s : { ...s, taskIds: ids };
  });
  const task = data.tasks[taskId];
  const completed = completedIn(data, target, task.completed);
  return {
    ...data,
    sections,
    tasks: { ...data.tasks, [taskId]: { ...task, projectId: target.projectId, completed } },
  };
}

export function createProject(data: Data, name: string, color: string, id: IdFn): Data {
  const title = name.trim();
  if (!title) return data;
  const project = { id: id(), name: title, color };
  return { ...data, projects: [...data.projects, project], sections: [...data.sections, ...sectionsFor(project.id, id)] };
}

export function updateProject(data: Data, projectId: string, patch: Partial<Omit<Project, 'id' | 'inbox'>>): Data {
  if (patch.name !== undefined && !patch.name.trim()) return data;
  return { ...data, projects: data.projects.map((p) => (p.id === projectId ? { ...p, ...patch } : p)) };
}

export function deleteProject(data: Data, projectId: string): Data {
  if (data.projects.find((p) => p.id === projectId)?.inbox) return data;
  const tasks = Object.fromEntries(Object.entries(data.tasks).filter(([, t]) => t.projectId !== projectId));
  return {
    ...data,
    projects: data.projects.filter((p) => p.id !== projectId),
    sections: data.sections.filter((s) => s.projectId !== projectId),
    tasks,
  };
}

export function addSection(data: Data, projectId: string, title: string, id: IdFn): Data {
  const text = title.trim();
  if (!text) return data;
  return { ...data, sections: [...data.sections, { id: id(), projectId, title: text, done: false, taskIds: [] }] };
}

export function renameSection(data: Data, sectionId: string, title: string): Data {
  const text = title.trim();
  if (!text) return data;
  return { ...data, sections: data.sections.map((s) => (s.id === sectionId ? { ...s, title: text } : s)) };
}

// Tasks of a deleted column go to a column of the same kind (open or done), so their state does not change.
// The last open column cannot be deleted: new tasks would have nowhere to go but "done".
export function canDeleteSection(data: Data, sectionId: string): boolean {
  const section = data.sections.find((s) => s.id === sectionId)!;
  const rest = projectSections(data, section.projectId).filter((s) => s.id !== sectionId);
  return rest.length > 0 && (section.done || rest.some((s) => !s.done));
}

export function deleteSection(data: Data, sectionId: string): Data {
  if (!canDeleteSection(data, sectionId)) return data;
  const section = data.sections.find((s) => s.id === sectionId)!;
  const rest = projectSections(data, section.projectId).filter((s) => s.id !== sectionId);
  const target = rest.find((s) => s.done === section.done) ?? rest[0];
  let next: Data = { ...data, sections: data.sections.filter((s) => s.id !== sectionId) };
  for (const taskId of section.taskIds) next = withTaskIn(next, taskId, next.sections.find((s) => s.id === target.id)!);
  return next;
}

export function addTask(data: Data, input: NewTask, id: IdFn): Data {
  const title = input.title.trim();
  if (!title) return data;
  const section = data.sections.find((s) => s.id === input.sectionId) ?? openSection(data, input.projectId);
  const task: Task = {
    id: id(),
    title,
    description: input.description?.trim() ?? '',
    projectId: input.projectId,
    priority: input.priority ?? 4,
    due: input.due ?? null,
    time: input.due ? input.time ?? null : null,
    labels: input.labels ?? [],
    subtasks: [],
    completed: false,
    createdAt: Date.now(),
  };
  return withTaskIn({ ...data, tasks: { ...data.tasks, [task.id]: task } }, task.id, section);
}

export function updateTask(data: Data, taskId: string, patch: Partial<Omit<Task, 'id' | 'projectId' | 'completed'>>): Data {
  const clean = { ...patch };
  if (clean.title !== undefined) {
    clean.title = clean.title.trim();
    if (!clean.title) delete clean.title;
  }
  return { ...data, tasks: { ...data.tasks, [taskId]: { ...data.tasks[taskId], ...clean } } };
}

export function moveTaskToProject(data: Data, taskId: string, projectId: string): Data {
  if (data.tasks[taskId].projectId === projectId) return data;
  return withTaskIn(data, taskId, openSection(data, projectId));
}

export function moveTaskToSection(data: Data, taskId: string, sectionId: string): Data {
  return withTaskIn(data, taskId, data.sections.find((s) => s.id === sectionId)!);
}

export function toggleTask(data: Data, taskId: string): Data {
  const task = data.tasks[taskId];
  const completed = !task.completed;
  const sections = projectSections(data, task.projectId);
  const target = completed ? sections.find((s) => s.done) : sections.find((s) => !s.done);
  if (target) return withTaskIn(data, taskId, target);
  return { ...data, tasks: { ...data.tasks, [taskId]: { ...task, completed } } };
}

export function deleteTask(data: Data, taskId: string): { data: Data; removed: RemovedTask | null } {
  const task = data.tasks[taskId];
  const section = sectionOf(data, taskId);
  if (!task || !section) return { data, removed: null };
  const { [taskId]: _removed, ...tasks } = data.tasks;
  return {
    data: {
      ...data,
      tasks,
      sections: data.sections.map((s) => (s.id === section.id ? { ...s, taskIds: s.taskIds.filter((t) => t !== taskId) } : s)),
    },
    removed: { task, sectionId: section.id, index: section.taskIds.indexOf(taskId) },
  };
}

export function restoreTask(data: Data, removed: RemovedTask): Data {
  const { task } = removed;
  if (!data.projects.some((p) => p.id === task.projectId)) return data;
  const section = data.sections.find((s) => s.id === removed.sectionId) ?? openSection(data, task.projectId);
  return withTaskIn({ ...data, tasks: { ...data.tasks, [task.id]: task } }, task.id, section, removed.index);
}

// Result of a drag on the board or list: new order of task ids per section.
export function applyBoard(data: Data, board: Record<string, string[]>): Data {
  const tasks = { ...data.tasks };
  const sections = data.sections.map((s) => {
    const ids = board[s.id];
    if (!ids) return s;
    for (const taskId of ids) {
      tasks[taskId] = { ...tasks[taskId], projectId: s.projectId, completed: completedIn(data, s, tasks[taskId].completed) };
    }
    return { ...s, taskIds: ids };
  });
  return { ...data, sections, tasks };
}

// --- dates ---

export function todayISO(now = new Date()): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const dayDiff = (a: string, b: string) => Math.round((utc(a).getTime() - utc(b).getTime()) / 86_400_000);
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type DueTone = 'overdue' | 'today' | 'soon' | 'later';

export function formatDue(due: string, today: string, time?: string | null): { text: string; tone: DueTone } {
  const { text, tone } = formatDay(due, today);
  return { text: time ? `${text} ${time}` : text, tone };
}

function formatDay(due: string, today: string): { text: string; tone: DueTone } {
  const diff = dayDiff(due, today);
  if (diff === 0) return { text: 'Сегодня', tone: 'today' };
  if (diff === 1) return { text: 'Завтра', tone: 'soon' };
  if (diff > 1 && diff < 7) {
    return { text: capitalize(utc(due).toLocaleDateString('ru-RU', { weekday: 'long', timeZone: 'UTC' })), tone: 'soon' };
  }
  const sameYear = due.slice(0, 4) === today.slice(0, 4);
  const text = utc(due).toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'short', timeZone: 'UTC', ...(sameYear ? {} : { year: 'numeric' }),
  });
  return { text, tone: diff < 0 ? 'overdue' : 'later' };
}

export function dayTitle(iso: string, today: string): string {
  const long = utc(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' });
  const diff = dayDiff(iso, today);
  const prefix = diff === 0 ? 'Сегодня · ' : diff === 1 ? 'Завтра · ' : '';
  return prefix + capitalize(long);
}

// --- views ---

const byPriority = (a: Task, b: Task) => a.priority - b.priority || (a.due ?? '').localeCompare(b.due ?? '');
const byTime = (a: Task, b: Task) => (a.time ?? '').localeCompare(b.time ?? '') || a.priority - b.priority;
const openTasks = (data: Data) => Object.values(data.tasks).filter((t) => !t.completed);

export function todayTasks(data: Data, today: string): Task[] {
  return openTasks(data).filter((t) => t.due !== null && t.due <= today).sort(byPriority);
}

export function upcomingTasks(data: Data, today: string, days: number): { date: string; tasks: Task[] }[] {
  const open = openTasks(data);
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i);
    return { date, tasks: open.filter((t) => t.due === date).sort(byTime) };
  });
}

// Calendar: every task of a day, open ones first, then by time.
export function tasksOnDate(data: Data, date: string): Task[] {
  return Object.values(data.tasks)
    .filter((t) => t.due === date)
    .sort((a, b) => Number(a.completed) - Number(b.completed) || byTime(a, b));
}

export function scheduleTask(data: Data, taskId: string, due: string, time: string | null): Data {
  return updateTask(data, taskId, { due, time });
}

const weekday = (iso: string) => (utc(iso).getUTCDay() + 6) % 7; // Monday = 0

export function weekDays(date: string): string[] {
  const monday = addDays(date, -weekday(date));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

// Six full weeks covering the month of the given date, starting on Monday.
export function monthGrid(date: string): string[] {
  const first = `${date.slice(0, 7)}-01`;
  const start = addDays(first, -weekday(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export function searchTasks(data: Data, query: string): Task[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return Object.values(data.tasks).filter((t) =>
    [t.title, t.description, ...t.labels].some((text) => text.toLowerCase().includes(q)));
}

export function labelTasks(data: Data, label: string): Task[] {
  return Object.values(data.tasks).filter((t) => t.labels.includes(label)).sort(byPriority);
}

export function allLabels(data: Data): string[] {
  return [...new Set(Object.values(data.tasks).flatMap((t) => t.labels))].sort((a, b) => a.localeCompare(b, 'ru'));
}

// --- the first version of the site kept a flat list under this key ---

export const LEGACY_KEY = 'todo-list.tasks';

export function migrateLegacy(data: Data, raw: string, id: IdFn): Data {
  let items: unknown;
  try {
    items = JSON.parse(raw);
  } catch {
    return data;
  }
  if (!Array.isArray(items)) return data;
  const inbox = data.projects[0];
  let next = data;
  for (const item of items) {
    if (typeof item?.title !== 'string' || typeof item?.completed !== 'boolean') continue;
    next = addTask(next, { title: item.title, projectId: inbox.id }, id);
    if (item.completed) next = toggleTask(next, openSection(next, inbox.id).taskIds.at(-1)!);
  }
  return next;
}
