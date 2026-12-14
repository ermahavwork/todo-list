import { useRef, useState } from 'react';
import {
  CalendarDays, CalendarRange, FileUp, Inbox, Monitor, Moon, Plus, Search, StickyNote, Sun, Table2, Tag,
} from 'lucide-react';
import { allLabels, createProject, todayISO, todayTasks } from '../model';
import { href, type Route } from '../route';
import { newId, useStore, type Theme } from '../store';

export const PROJECT_COLORS = ['#e5484d', '#f08c00', '#2f9e44', '#0f7b63', '#3e7bfa', '#7950f2', '#d6336c', '#868e96'];

function NavLink({ to, active, icon, children, count, tone }: {
  to: string; active: boolean; icon: React.ReactNode; children: React.ReactNode; count?: number; tone?: string;
}) {
  return (
    <a className={`nav-link ${active ? 'active' : ''}`} href={to} aria-current={active ? 'page' : undefined}>
      {icon}
      <span className="nav-text">{children}</span>
      {count ? <span className={`count ${tone ?? ''}`}>{count}</span> : null}
    </a>
  );
}

const THEMES: [Theme, string, React.ReactNode][] = [
  ['light', 'Светлая тема', <Sun size={16} key="l" />],
  ['dark', 'Тёмная тема', <Moon size={16} key="d" />],
  ['system', 'Как в системе', <Monitor size={16} key="s" />],
];

export function Sidebar({ open, route, onAdd, onClose }: { open: boolean; route: Route; onAdd: () => void; onClose: () => void }) {
  const state = useStore();
  const [newProject, setNewProject] = useState<string | null>(null);
  const today = todayISO();
  const todayList = todayTasks(state, today);
  const overdue = todayList.some((t) => t.due! < today);
  const openCount = (projectId: string) => Object.values(state.tasks).filter((t) => t.projectId === projectId && !t.completed).length;
  const [inbox, ...projects] = state.projects;
  const is = (kind: Route['kind'], id?: string) =>
    route.kind === kind && (id === undefined || ('id' in route && route.id === id) || ('name' in route && route.name === id));

  // Enter submits and Escape cancels; both close the field, so the blur that may follow is ignored.
  const closing = useRef(false);
  function addProject(event: React.FormEvent) {
    event.preventDefault();
    if (closing.current) return;
    closing.current = true;
    if (!newProject?.trim()) return setNewProject(null);
    const color = PROJECT_COLORS[state.projects.length % PROJECT_COLORS.length];
    state.act((d) => createProject(d, newProject, color, newId));
    const created = useStore.getState().projects.at(-1)!;
    setNewProject(null);
    location.hash = href({ kind: 'project', id: created.id });
  }

  return (
    <>
      <div className={`sidebar-backdrop ${open ? 'open' : ''}`} onClick={onClose} />
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Навигация">
        <div className="brand">
          <span className="logo" aria-hidden="true" />
          <span>Задачи</span>
        </div>

        <button className="button primary add-main" onClick={onAdd}><Plus size={18} />Добавить задачу <kbd>Q</kbd></button>

        <label className="search">
          <Search size={16} />
          <input
            type="search"
            placeholder="Поиск"
            aria-label="Поиск задач"
            value={route.kind === 'search' ? route.query : ''}
            onChange={(e) => { location.hash = href({ kind: 'search', query: e.target.value }); }}
          />
        </label>

        <nav className="nav">
          <NavLink to={href({ kind: 'today' })} active={is('today')} icon={<CalendarDays size={18} />} count={todayList.length} tone={overdue ? 'danger' : ''}>Сегодня</NavLink>
          <NavLink to={href({ kind: 'upcoming' })} active={is('upcoming')} icon={<CalendarRange size={18} />}>Предстоящие</NavLink>
          <NavLink to={href({ kind: 'project', id: inbox.id })} active={is('project', inbox.id)} icon={<Inbox size={18} />} count={openCount(inbox.id)}>Входящие</NavLink>
        </nav>

        <div className="nav-group">
          <div className="nav-heading">
            <span>Проекты</span>
            <button className="icon-button small" aria-label="Новый проект" onClick={() => { closing.current = false; setNewProject(''); }}><Plus size={16} /></button>
          </div>
          {projects.map((p) => (
            <NavLink key={p.id} to={href({ kind: 'project', id: p.id })} active={is('project', p.id)} icon={<i className="dot" style={{ background: p.color }} />} count={openCount(p.id)}>
              {p.name}
            </NavLink>
          ))}
          {newProject !== null && (
            <form onSubmit={addProject} className="inline-form">
              <input
                autoFocus
                value={newProject}
                placeholder="Название проекта"
                aria-label="Название проекта"
                onChange={(e) => setNewProject(e.target.value)}
                onBlur={addProject}
                onKeyDown={(e) => { if (e.key === 'Escape') { closing.current = true; setNewProject(null); } }}
              />
            </form>
          )}
        </div>

        <div className="nav-group">
          <div className="nav-heading"><span>Рабочее пространство</span></div>
          <NavLink to={href({ kind: 'notes' })} active={is('notes')} icon={<StickyNote size={18} />} count={state.notes.length}>Заметки</NavLink>
          <NavLink to={href({ kind: 'tables' })} active={is('tables') || is('table')} icon={<Table2 size={18} />} count={state.tables.length}>Таблицы</NavLink>
          <NavLink to={href({ kind: 'data' })} active={is('data')} icon={<FileUp size={18} />}>Импорт и экспорт</NavLink>
        </div>

        {allLabels(state).length > 0 && (
          <div className="nav-group">
            <div className="nav-heading"><span>Метки</span></div>
            {allLabels(state).map((label) => (
              <NavLink key={label} to={href({ kind: 'label', name: label })} active={is('label', label)} icon={<Tag size={16} />}>{label}</NavLink>
            ))}
          </div>
        )}

        <div className="theme-switch" role="radiogroup" aria-label="Тема оформления">
          {THEMES.map(([value, label, icon]) => (
            <button key={value} role="radio" aria-checked={state.theme === value} aria-label={label} title={label} onClick={() => state.setTheme(value)}>
              {icon}
            </button>
          ))}
        </div>
      </aside>
    </>
  );
}
