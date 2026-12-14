import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  addDays, addTask, createProject, deleteTask, emptyData, LEGACY_KEY, migrateLegacy, todayISO, toggleTask,
  updateTask, type Data, type RemovedTask,
} from './model';
import { createNote, createTable, isData, updateNote } from './workspace';

export type Theme = 'light' | 'dark' | 'system';
export type ViewMode = 'list' | 'board';
export type CalendarMode = 'month' | 'week' | 'list';

interface State extends Data {
  theme: Theme;
  viewMode: Record<string, ViewMode>;
  showCompleted: boolean;
  calendarMode: CalendarMode;
  lastRemoved: RemovedTask | null;
  act: (change: (data: Data) => Data) => void;
  setTheme: (theme: Theme) => void;
  setViewMode: (projectId: string, mode: ViewMode) => void;
  setShowCompleted: (show: boolean) => void;
  setCalendarMode: (mode: CalendarMode) => void;
  setLastRemoved: (removed: RemovedTask | null) => void;
}

export const newId = () => crypto.randomUUID();

export const useSaveFailed = create<boolean>(() => false);

// First visit: a small example project so the board is not empty.
function firstRunData(): Data {
  const legacy = localStorage.getItem(LEGACY_KEY);
  if (legacy) return migrateLegacy(emptyData(newId), legacy, newId);

  const today = todayISO();
  let data = emptyData(newId);
  const inbox = data.projects[0].id;
  data = addTask(data, { title: 'Позвонить в банк насчёт карты', projectId: inbox, priority: 2, due: today }, newId);
  data = addTask(data, { title: 'Записаться к стоматологу', projectId: inbox, due: addDays(today, 2), labels: ['здоровье'] }, newId);

  data = createProject(data, 'Ремонт квартиры', '#e5484d', newId);
  const repair = data.projects[1].id;
  const [todo, doing] = data.sections.filter((s) => s.projectId === repair);
  data = addTask(data, { title: 'Выбрать обои в спальню', projectId: repair, sectionId: todo.id, priority: 3, labels: ['магазин'] }, newId);
  data = addTask(data, { title: 'Заказать замер окон', projectId: repair, sectionId: todo.id, due: addDays(today, 1), priority: 1 }, newId);
  data = addTask(data, { title: 'Покрасить стены в коридоре', projectId: repair, sectionId: doing.id, due: addDays(today, 4), description: 'Краска — светло-серая, 2 слоя.' }, newId);
  const walls = data.sections.find((s) => s.id === doing.id)!.taskIds[0];
  data = updateTask(data, walls, {
    subtasks: [
      { id: newId(), title: 'Купить краску и валики', done: true },
      { id: newId(), title: 'Заклеить плинтусы', done: false },
      { id: newId(), title: 'Первый слой', done: false },
    ],
  });
  data = addTask(data, { title: 'Демонтировать старую плитку', projectId: repair, sectionId: todo.id }, newId);
  const tiles = data.sections.find((s) => s.id === todo.id)!.taskIds.at(-1)!;
  data = toggleTask(data, tiles);

  data = createTable(data, 'Смета на ремонт', ['Статья', 'Магазин', 'Сумма, ₽', 'Статус'], [
    ['Краска для стен, 10 л', 'Леруа', '6400', 'Куплено'],
    ['Обои в спальню', 'Обои.ру', '12800', 'Выбираю'],
    ['Замер окон', 'Окна-Сервис', '0', 'Заказать'],
  ], newId);
  data = createNote(data, newId);
  return updateNote(data, data.notes[0].id, {
    title: 'Как здесь работать',
    body: 'Быстрое добавление понимает слова: «Купить молоко завтра p1 #Входящие @магазин».\n\n'
      + 'На доске задачи перетаскиваются между колонками, колонка «Готово» отмечает задачу выполненной.\n\n'
      + 'Задачи и таблицы можно загрузить из CSV или Excel в разделе «Импорт и экспорт».',
  });
}

export const useStore = create<State>()(
  persist(
    (set) => ({
      ...firstRunData(),
      theme: 'system',
      viewMode: {},
      showCompleted: false,
      calendarMode: 'month',
      lastRemoved: null,
      act: (change) => set((state) => change(state)),
      setTheme: (theme) => set({ theme }),
      setViewMode: (projectId, mode) => set((state) => ({ viewMode: { ...state.viewMode, [projectId]: mode } })),
      setShowCompleted: (showCompleted) => set({ showCompleted }),
      setCalendarMode: (calendarMode) => set({ calendarMode }),
      setLastRemoved: (lastRemoved) => set({ lastRemoved }),
    }),
    {
      name: 'todo-app',
      version: 1,
      storage: createJSONStorage(() => ({
        getItem: (key) => localStorage.getItem(key),
        removeItem: (key) => localStorage.removeItem(key),
        // Full or blocked storage: keep working in memory and tell the user instead of failing every action.
        setItem: (key, value) => {
          try {
            localStorage.setItem(key, value);
            if (useSaveFailed.getState()) useSaveFailed.setState(false, true);
          } catch {
            if (!useSaveFailed.getState()) useSaveFailed.setState(true, true);
          }
        },
      })),
      partialize: ({ projects, sections, tasks, notes, tables, theme, viewMode, showCompleted, calendarMode }) =>
        ({ projects, sections, tasks, notes, tables, theme, viewMode, showCompleted, calendarMode }),
      // All pages on one github.io domain share localStorage: ignore data that is not ours.
      merge: (saved, current) => {
        return isData(saved) ? { ...current, ...(saved as Partial<State>) } : current;
      },
    },
  ),
);

// Keep several open tabs in sync.
window.addEventListener('storage', (event) => {
  if (event.key === 'todo-app') useStore.persist.rehydrate();
});

// Delete with a chance to undo from the toast.
export function removeTask(taskId: string) {
  const { data, removed } = deleteTask(useStore.getState(), taskId);
  useStore.setState({ ...data, lastRemoved: removed });
}
