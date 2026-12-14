import { useEffect, useRef, useState } from 'react';
import { DragDropProvider, useDraggable, useDroppable } from '@dnd-kit/react';
import { CalendarDays, ChevronLeft, ChevronRight, LayoutList, Rows3 } from 'lucide-react';
import {
  addDays, dayTitle, monthGrid, scheduleTask, tasksOnDate, todayISO, upcomingTasks, weekDays, type Task,
} from '../model';
import { useShallow } from 'zustand/react/shallow';
import { useStore, type CalendarMode } from '../store';
import { monthTitle, shiftMonth } from './DatePicker';
import { Group } from './SmartView';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));

type OnAdd = (due: string, time: string | null) => void;

function Chip({ task, onOpen, showTime = true }: { task: Task; onOpen: (id: string) => void; showTime?: boolean }) {
  const { ref, isDragging } = useDraggable({ id: task.id });
  const color = useStore((s) => s.projects.find((p) => p.id === task.projectId)?.color);
  return (
    <button
      ref={ref}
      type="button"
      className={`chip-task p${task.priority} ${task.completed ? 'completed' : ''} ${isDragging ? 'dragging' : ''}`}
      style={{ '--project': color } as React.CSSProperties}
      onClick={(e) => { e.stopPropagation(); onOpen(task.id); }}
      title={task.title}
    >
      {showTime && task.time && <time>{task.time}</time>}
      <span>{task.title}</span>
    </button>
  );
}

function DayCell({ date, month, today, onOpen, onAdd }: { date: string; month: string; today: string; onOpen: (id: string) => void; onAdd: OnAdd }) {
  const tasks = useStore(useShallow((s) => tasksOnDate(s, date)));
  const { ref, isDropTarget } = useDroppable({ id: `day:${date}` });
  const shown = tasks.slice(0, 4);
  return (
    <div
      ref={ref}
      role="gridcell"
      aria-label={dayTitle(date, today)}
      className={['day-cell', date.slice(0, 7) !== month.slice(0, 7) && 'other', date === today && 'today', date < today && 'past', isDropTarget && 'drop-target'].filter(Boolean).join(' ')}
      onClick={() => onAdd(date, null)}
    >
      <span className="day-number">{Number(date.slice(8))}</span>
      {shown.map((t) => <Chip key={t.id} task={t} onOpen={onOpen} />)}
      {tasks.length > shown.length && <span className="more">ещё {tasks.length - shown.length}</span>}
    </div>
  );
}

function Slot({ date, hour, today, onOpen, onAdd }: { date: string; hour: string | null; today: string; onOpen: (id: string) => void; onAdd: OnAdd }) {
  const tasks = useStore(useShallow((s) => tasksOnDate(s, date).filter((t) => (hour === null ? !t.time : t.time?.slice(0, 2) === hour))));
  const { ref, isDropTarget } = useDroppable({ id: `slot:${date}:${hour ?? ''}` });
  const now = new Date();
  const nowLine = date === today && hour !== null && Number(hour) === now.getHours();
  return (
    <div
      ref={ref}
      className={`slot ${hour === null ? 'all-day' : ''} ${isDropTarget ? 'drop-target' : ''} ${date === today ? 'today' : ''}`}
      aria-label={`${dayTitle(date, today)}${hour === null ? ', без времени' : `, ${hour}:00`}`}
      onClick={() => onAdd(date, hour === null ? null : `${hour}:00`)}
    >
      {nowLine && <i className="now-line" style={{ top: `${(now.getMinutes() / 60) * 100}%` }} />}
      {tasks.map((t) => <Chip key={t.id} task={t} onOpen={onOpen} />)}
    </div>
  );
}

function WeekGrid({ days, today, onOpen, onAdd }: { days: string[]; today: string; onOpen: (id: string) => void; onAdd: OnAdd }) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo({ top: 8 * 48 }); }, []);
  return (
    <div className="week">
      <div className="week-head">
        <span />
        {days.map((d, i) => (
          <div key={d} className={`week-day ${d === today ? 'today' : ''}`}>
            <small>{WEEKDAYS[i]}</small><strong>{Number(d.slice(8))}</strong>
          </div>
        ))}
      </div>
      <div className="week-row all-day-row">
        <span className="hour">весь день</span>
        {days.map((d) => <Slot key={d} date={d} hour={null} today={today} onOpen={onOpen} onAdd={onAdd} />)}
      </div>
      <div className="week-body" ref={scroller}>
        {HOURS.map((h) => (
          <div key={h} className="week-row">
            <span className="hour">{h}:00</span>
            {days.map((d) => <Slot key={d} date={d} hour={h} today={today} onOpen={onOpen} onAdd={onAdd} />)}
          </div>
        ))}
      </div>
    </div>
  );
}

const MODES: [CalendarMode, string, React.ReactNode][] = [
  ['month', 'Месяц', <CalendarDays size={16} key="m" />],
  ['week', 'Неделя', <Rows3 size={16} key="w" />],
  ['list', 'Список', <LayoutList size={16} key="l" />],
];

export function CalendarView({ onOpen, onAdd }: { onOpen: (id: string) => void; onAdd: OnAdd }) {
  const today = todayISO();
  const mode = useStore((s) => s.calendarMode);
  const setMode = useStore((s) => s.setCalendarMode);
  const act = useStore((s) => s.act);
  const state = useStore();
  const [cursor, setCursor] = useState(today);

  const days = weekDays(cursor);
  const title = mode === 'month'
    ? monthTitle(cursor)
    : mode === 'week'
      ? `${Number(days[0].slice(8))} ${days[0].slice(5, 7) !== days[6].slice(5, 7) ? new Date(`${days[0]}T00:00:00Z`).toLocaleDateString('ru-RU', { month: 'short', timeZone: 'UTC' }) : ''} – ${new Date(`${days[6]}T00:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}`
      : 'Две недели';
  const step = (dir: number) => setCursor(mode === 'month' ? shiftMonth(cursor, dir) : addDays(cursor, 7 * dir));

  return (
    <div className="view calendar-view">
      <header className="view-head">
        <h1>Календарь <small>{title}</small></h1>
        <div className="view-actions">
          {mode !== 'list' && (
            <div className="cal-nav">
              <button className="icon-button" aria-label="Назад" onClick={() => step(-1)}><ChevronLeft size={18} /></button>
              <button className="button" onClick={() => setCursor(today)}>Сегодня</button>
              <button className="icon-button" aria-label="Вперёд" onClick={() => step(1)}><ChevronRight size={18} /></button>
            </div>
          )}
          <div className="segmented" role="radiogroup" aria-label="Вид календаря">
            {MODES.map(([value, label, icon]) => (
              <button key={value} role="radio" aria-checked={mode === value} onClick={() => setMode(value)}>{icon}{label}</button>
            ))}
          </div>
        </div>
      </header>

      {mode === 'list' ? (
        upcomingTasks(state, today, 14).map((day) => (
          <Group key={day.date} title={dayTitle(day.date, today)} tasks={day.tasks} onOpen={onOpen} due={day.date} />
        ))
      ) : (
        <DragDropProvider
          onDragEnd={(event) => {
            const { source, target } = event.operation;
            if (event.canceled || !source || !target) return;
            const [kind, date, hour] = String(target.id).split(':');
            const taskId = String(source.id);
            const task = useStore.getState().tasks[taskId];
            let time: string | null;
            if (kind === 'day') time = task.time ?? null; // month view: keep the time, change the day
            else if (!hour) time = null;
            else time = task.time?.slice(0, 2) === hour ? task.time : `${hour}:00`;
            act((d) => scheduleTask(d, taskId, date, time));
          }}
        >
          {mode === 'month' ? (
            <div className="month" role="grid" aria-label={monthTitle(cursor)}>
              {WEEKDAYS.map((d) => <span key={d} className="month-weekday">{d}</span>)}
              {monthGrid(cursor).map((date) => (
                <DayCell key={date} date={date} month={cursor} today={today} onOpen={onOpen} onAdd={onAdd} />
              ))}
            </div>
          ) : (
            <WeekGrid days={days} today={today} onOpen={onOpen} onAdd={onAdd} />
          )}
        </DragDropProvider>
      )}
    </div>
  );
}
