// Notes, tables, and moving data in and out of spreadsheets.
import Papa from 'papaparse';
import {
  addTask, createProject, openSection, toggleTask, type Data, type Priority, type Section, type Table,
} from './model';

type IdFn = () => string;

// --- notes ---

export function createNote(data: Data, id: IdFn): Data {
  const note = { id: id(), title: '', body: '', pinned: false, updatedAt: Date.now() };
  return { ...data, notes: [note, ...data.notes] };
}

export function updateNote(data: Data, noteId: string, patch: { title?: string; body?: string; pinned?: boolean }): Data {
  return { ...data, notes: data.notes.map((n) => (n.id === noteId ? { ...n, ...patch, updatedAt: Date.now() } : n)) };
}

export function deleteNote(data: Data, noteId: string): Data {
  return { ...data, notes: data.notes.filter((n) => n.id !== noteId) };
}

// --- tables ---

export function createTable(data: Data, name: string, columns: string[], rows: string[][], id: IdFn): Data {
  const width = rows.reduce((max, r) => Math.max(max, r.length), columns.length);
  const pad = (row: string[]) => Array.from({ length: width }, (_, i) => row[i] ?? '');
  const table = { id: id(), name: name.trim() || 'Новая таблица', columns: pad(columns), rows: rows.map(pad), updatedAt: Date.now() };
  return { ...data, tables: [table, ...data.tables] };
}

export function deleteTable(data: Data, tableId: string): Data {
  return { ...data, tables: data.tables.filter((t) => t.id !== tableId) };
}

export type TableEdit =
  | { type: 'rename'; name: string }
  | { type: 'addRow' }
  | { type: 'deleteRow'; row: number }
  | { type: 'addColumn'; name: string }
  | { type: 'renameColumn'; column: number; name: string }
  | { type: 'deleteColumn'; column: number }
  | { type: 'setCell'; row: number; column: number; value: string };

function applyEdit(t: Table, edit: TableEdit): Table {
    const { columns, rows } = t;
    switch (edit.type) {
      case 'rename':
        return edit.name.trim() ? { ...t, name: edit.name.trim() } : t;
      case 'addRow':
        return { ...t, rows: [...rows, columns.map(() => '')] };
      case 'deleteRow':
        return { ...t, rows: rows.filter((_, i) => i !== edit.row) };
      case 'addColumn':
        return { ...t, columns: [...columns, edit.name], rows: rows.map((r) => [...r, '']) };
      case 'renameColumn':
        return { ...t, columns: columns.map((c, i) => (i === edit.column ? edit.name : c)) };
      case 'deleteColumn':
        return { ...t, columns: columns.filter((_, i) => i !== edit.column), rows: rows.map((r) => r.filter((_, i) => i !== edit.column)) };
      case 'setCell':
        return { ...t, rows: rows.map((r, i) => (i === edit.row ? r.map((c, j) => (j === edit.column ? edit.value : c)) : r)) };
    }
}

export function tableEdit(data: Data, tableId: string, edit: TableEdit): Data {
  const tables = data.tables.map((t) => {
    if (t.id !== tableId) return t;
    const changed = applyEdit(t, edit);
    return changed === t ? t : { ...changed, updatedAt: Date.now() };
  });
  return { ...data, tables };
}

// --- reading spreadsheets ---

export function parseCsv(text: string): string[][] {
  // Keep leading tabs: an empty first cell copied from Excel is still a column.
  const clean = text.replace(/^\ufeff/, '').replace(/[\r\n]+$/, '');
  const result = Papa.parse<string[]>(clean, { skipEmptyLines: 'greedy' });
  return result.data;
}

export function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    const iso = value.toISOString();
    return iso.slice(11, 16) === '00:00' ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
  }
  if (typeof value === 'boolean') return value ? 'да' : 'нет';
  return String(value).trim();
}

export async function readSpreadsheet(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import('read-excel-file/browser');
    const rows = await readSheet(file);
    return rows.map((row) => row.map(cellText)).filter((row) => row.some(Boolean));
  }
  return parseCsv(await file.text());
}

// --- tasks from rows ---

export type Field = 'title' | 'description' | 'due' | 'priority' | 'labels' | 'section' | 'project' | 'completed';
export type Mapping = Partial<Record<Field, number>>;

export const FIELD_NAMES: Record<Field, string> = {
  title: 'Название',
  description: 'Описание',
  project: 'Проект',
  section: 'Колонка / статус',
  due: 'Срок',
  priority: 'Приоритет',
  labels: 'Метки',
  completed: 'Выполнено',
};

const HEADER_WORDS: [Field, RegExp][] = [
  ['title', /^(название|задача|заголовок|наименование|title|name|task|summary)$/i],
  ['description', /^(описание|комментарий|примечание|детали|description|notes?|details)$/i],
  ['due', /^(срок|дата|дедлайн|due|deadline|date|due date)$/i],
  ['priority', /^(приоритет|важность|priority)$/i],
  ['labels', /^(метки|теги|тэги|labels|tags)$/i],
  ['section', /^(статус|колонка|этап|стадия|раздел|status|stage|column|section)$/i],
  ['project', /^(проект|project|список|list)$/i],
  ['completed', /^(выполнено|готово|сделано|done|completed)$/i],
];

export function guessMapping(header: string[]): Mapping {
  const mapping: Mapping = {};
  header.forEach((name, index) => {
    const field = HEADER_WORDS.find(([, re]) => re.test(name.trim()))?.[0];
    if (field && mapping[field] === undefined) mapping[field] = index;
  });
  return mapping;
}

function parsePriority(value: string): Priority | undefined {
  const v = value.trim().toLowerCase();
  const number = /^p?([1-4])$/.exec(v);
  if (number) return Number(number[1]) as Priority;
  if (/^не\s?(срочн|важн)/.test(v)) return 3;
  if (/высок|срочн|критич|high|urgent/.test(v)) return 1;
  if (/средн|medium|normal/.test(v)) return 2;
  if (/низк|low/.test(v)) return 3;
  return undefined;
}

function parseDate(value: string): string | null {
  const v = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  const ru = /^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:\s|$)/.exec(v);
  const parts = iso ? [iso[1], iso[2], iso[3]] : ru ? [ru[3], ru[2], ru[1]] : null;
  if (!parts) return null;
  const [y, m, d] = parts;
  const date = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const check = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(check.getTime()) && check.getUTCDate() === Number(d) ? date : null;
}

function parseTime(value: string): string | null {
  const m = /[\sT](\d{1,2}):(\d{2})/.exec(value);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}

const DONE_WORDS = /^(готово|выполнено|сделано|закрыто|done|completed?|closed)$/i;
const YES = /^(да|yes|true|1|x|\+|✓|✔)$/i;

function findSection(data: Data, projectId: string, title: string, id: IdFn): { data: Data; section: Section } {
  const existing = data.sections.find((s) => s.projectId === projectId && s.title.toLowerCase() === title.toLowerCase());
  if (existing) return { data, section: existing };
  const section: Section = { id: id(), projectId, title, done: DONE_WORDS.test(title), taskIds: [] };
  return { data: { ...data, sections: [...data.sections, section] }, section };
}

function findProject(data: Data, name: string, id: IdFn): { data: Data; projectId: string } {
  const existing = data.projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (existing) return { data, projectId: existing.id };
  const next = createProject(data, name, '#3e7bfa', id);
  return { data: next, projectId: next.projects.at(-1)!.id };
}

export function importTasks(data: Data, rows: string[][], mapping: Mapping, projectId: string, id: IdFn): { data: Data; count: number } {
  let next = data;
  let count = 0;
  const cell = (row: string[], field: Field) => (mapping[field] === undefined ? '' : (row[mapping[field]!] ?? '').trim());

  for (const row of rows) {
    const title = cell(row, 'title');
    if (!title) continue;

    let target = projectId;
    const projectName = cell(row, 'project');
    if (projectName) ({ data: next, projectId: target } = findProject(next, projectName, id));

    let sectionId: string | undefined;
    const sectionTitle = cell(row, 'section');
    if (sectionTitle) {
      const found = findSection(next, target, sectionTitle, id);
      next = found.data;
      sectionId = found.section.id;
    }

    next = addTask(next, {
      title,
      projectId: target,
      sectionId,
      description: cell(row, 'description'),
      due: parseDate(cell(row, 'due')),
      time: parseTime(cell(row, 'due')),
      priority: parsePriority(cell(row, 'priority')),
      labels: cell(row, 'labels').split(/[,;]/).map((l) => l.trim()).filter(Boolean),
    }, id);

    const taskId = (sectionId ? next.sections.find((s) => s.id === sectionId)! : openSection(next, target)).taskIds.at(-1)!;
    if (YES.test(cell(row, 'completed')) && !next.tasks[taskId].completed) next = toggleTask(next, taskId);
    count++;
  }
  return { data: next, count };
}

// --- backup ---

export function parseBackup(text: string): Data | null {
  let raw: Partial<Data>;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const data = { ...raw, notes: raw?.notes ?? [], tables: raw?.tables ?? [] };
  return isData(data) ? data : null;
}

// Shape check for data from a file or localStorage: every task a column points to must exist.
export function isData(value: unknown): value is Data {
  const d = value as Partial<Data> | null;
  if (!d || !Array.isArray(d.projects) || d.projects.length === 0 || !Array.isArray(d.sections)) return false;
  if (typeof d.tasks !== 'object' || d.tasks === null || !Array.isArray(d.notes) || !Array.isArray(d.tables)) return false;
  return d.sections.every((s) => Array.isArray(s?.taskIds) && s.taskIds.every((id) => d.tasks![id]?.title !== undefined));
}

// --- export ---

export function tasksToCsv(data: Data): string {
  const rows = data.sections.flatMap((section) => section.taskIds.map((taskId) => {
    const t = data.tasks[taskId];
    return [
      t.title,
      t.description,
      data.projects.find((p) => p.id === t.projectId)?.name ?? '',
      section.title,
      t.due ? `${t.due}${t.time ? ` ${t.time}` : ''}` : '',
      `p${t.priority}`,
      t.labels.join(', '),
      t.completed ? 'да' : 'нет',
    ];
  }));
  return Papa.unparse({ fields: ['Название', 'Описание', 'Проект', 'Колонка', 'Срок', 'Приоритет', 'Метки', 'Выполнено'], data: rows }, { escapeFormulae: true });
}

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob(['﻿', content], { type }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  URL.revokeObjectURL(url);
}
