// Quick add: "Купить молоко завтра p1 #Дом @магазин".
import { addDays, type Priority, type Project } from './model';

export interface QuickAdd {
  title: string;
  due: string | null;
  time: string | null;
  priority: Priority | null;
  projectId: string | null;
  labels: string[];
}

const WEEKDAYS: [RegExp, number][] = [
  [/^(пн|понедельник)$/, 1],
  [/^(вт|вторник)$/, 2],
  [/^(ср|среду|среда)$/, 3],
  [/^(чт|четверг)$/, 4],
  [/^(пт|пятницу|пятница)$/, 5],
  [/^(сб|субботу|суббота)$/, 6],
  [/^(вс|воскресенье)$/, 0],
];

const RELATIVE: Record<string, number> = { сегодня: 0, завтра: 1, послезавтра: 2 };

function weekdayDate(word: string, today: string): string | null {
  const match = WEEKDAYS.find(([re]) => re.test(word));
  if (!match) return null;
  const current = new Date(`${today}T00:00:00Z`).getUTCDay();
  const ahead = (match[1] - current + 7) % 7 || 7;
  return addDays(today, ahead);
}

function numericDate(word: string, today: string): string | null {
  const m = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/.exec(word);
  if (!m) return null;
  const [day, month] = [Number(m[1]), Number(m[2])];
  let year = m[3] ? Number(m[3]) : Number(today.slice(0, 4));
  const iso = (y: number) => `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const valid = (y: number) => {
    const d = new Date(`${iso(y)}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.getUTCDate() === day;
  };
  if (!m[3] && iso(year) < today) year += 1;
  return valid(year) ? iso(year) : null;
}

function clockTime(word: string): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(word);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '');

export function parseQuickAdd(text: string, projects: Project[], today: string): QuickAdd {
  const result: QuickAdd = { title: text.trim(), due: null, time: null, priority: null, projectId: null, labels: [] };
  const kept: string[] = [];
  const words = text.trim().split(/\s+/);

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const lower = word.toLowerCase();
    const priority = /^p([1-4])$/i.exec(word);
    const project = word.startsWith('#') ? projects.find((p) => squash(p.name) === squash(word.slice(1))) : undefined;
    // "в пятницу": the preposition goes away together with the weekday.
    const weekday = lower === 'в' && words[i + 1] ? weekdayDate(words[i + 1].toLowerCase(), today) : null;
    const timeAfterV = lower === 'в' && words[i + 1] ? clockTime(words[i + 1]) : null;

    if (priority) result.priority = Number(priority[1]) as Priority;
    else if (project) result.projectId = project.id;
    else if (word.startsWith('@') && word.length > 1) result.labels.push(word.slice(1));
    else if (Object.hasOwn(RELATIVE, lower)) result.due = addDays(today, RELATIVE[lower]);
    else if (weekday) { result.due = weekday; i++; }
    else if (timeAfterV) { result.time = timeAfterV; i++; }
    else if (clockTime(word)) result.time = clockTime(word);
    else if (weekdayDate(lower, today)) result.due = weekdayDate(lower, today);
    else if (numericDate(word, today)) result.due = numericDate(word, today);
    else kept.push(word);
  }

  if (kept.length === 0) return { title: text.trim(), due: null, time: null, priority: null, projectId: null, labels: [] };
  // A time without a date means today.
  if (result.time && !result.due) result.due = today;
  return { ...result, title: kept.join(' ') };
}
