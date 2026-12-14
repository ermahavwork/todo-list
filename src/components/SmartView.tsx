import { useState } from 'react';
import { Plus } from 'lucide-react';
import { dayTitle, labelTasks, searchTasks, todayISO, todayTasks, upcomingTasks, type Task } from '../model';
import type { Route } from '../route';
import { useStore } from '../store';
import { AddTaskForm } from './AddTaskForm';
import { TaskRow } from './TaskBits';

type SmartRoute = Extract<Route, { kind: 'today' | 'upcoming' | 'label' | 'search' }>;

function Group({ title, tasks, onOpen, due, tone }: { title: string; tasks: Task[]; onOpen: (id: string) => void; due?: string; tone?: string }) {
  const inbox = useStore((s) => s.projects[0].id);
  const [adding, setAdding] = useState(false);
  return (
    <section className="list-section">
      <div className="section-head"><h3 className={tone}>{title}</h3><span className="section-count">{tasks.length}</span></div>
      {tasks.map((t) => <TaskRow key={t.id} task={t} onOpen={onOpen} showProject />)}
      {due && (adding
        ? <AddTaskForm projectId={inbox} due={due} onDone={() => setAdding(false)} />
        : <button className="add-inline" onClick={() => setAdding(true)}><Plus size={16} />Добавить задачу</button>)}
    </section>
  );
}

export function SmartView({ route, onOpen }: { route: SmartRoute; onOpen: (id: string) => void }) {
  const state = useStore();
  const today = todayISO();

  if (route.kind === 'today') {
    const list = todayTasks(state, today);
    const overdue = list.filter((t) => t.due! < today);
    return (
      <div className="view">
        <header className="view-head"><h1>Сегодня <small>{dayTitle(today, today).replace('Сегодня · ', '')}</small></h1></header>
        {list.length === 0 && <p className="empty-state">На сегодня задач нет. Добавьте задачу со сроком «сегодня» или отдохните.</p>}
        {overdue.length > 0 && <Group title="Просрочено" tasks={overdue} onOpen={onOpen} tone="danger" />}
        <Group title="На сегодня" tasks={list.filter((t) => t.due === today)} onOpen={onOpen} due={today} />
      </div>
    );
  }

  if (route.kind === 'upcoming') {
    return (
      <div className="view">
        <header className="view-head"><h1>Предстоящие <small>две недели</small></h1></header>
        {upcomingTasks(state, today, 14).map((day) => (
          <Group key={day.date} title={dayTitle(day.date, today)} tasks={day.tasks} onOpen={onOpen} due={day.date} />
        ))}
      </div>
    );
  }

  const isLabel = route.kind === 'label';
  const results = isLabel ? labelTasks(state, route.name) : searchTasks(state, route.query);
  return (
    <div className="view">
      <header className="view-head">
        <h1>{isLabel ? `@${route.name}` : route.query ? `Поиск: «${route.query}»` : 'Поиск'}</h1>
      </header>
      {results.length === 0
        ? <p className="empty-state">{isLabel || route.query ? 'Ничего не найдено.' : 'Введите запрос в поле поиска слева.'}</p>
        : results.map((t) => <TaskRow key={t.id} task={t} onOpen={onOpen} showProject />)}
    </div>
  );
}
