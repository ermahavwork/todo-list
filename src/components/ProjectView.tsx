import { useRef, useState } from 'react';
import { DragDropProvider, useDroppable } from '@dnd-kit/react';
import { useSortable } from '@dnd-kit/react/sortable';
import { CollisionPriority } from '@dnd-kit/abstract';
import { move } from '@dnd-kit/helpers';
import { CheckCircle2, Columns3, LayoutList, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import {
  addSection, applyBoard, canDeleteSection, deleteProject, deleteSection, renameSection, updateProject, type Data, type Project,
  type Section, type Task,
} from '../model';
import { href } from '../route';
import { newId, useStore } from '../store';
import { AddTaskForm } from './AddTaskForm';
import { PROJECT_COLORS } from './Sidebar';
import { DeleteTaskButton, TaskCheck, TaskMeta } from './TaskBits';

type Mode = 'list' | 'board';

function SortableTask({ task, index, section, mode, onOpen }: {
  task: Task; index: number; section: Section; mode: Mode; onOpen: (id: string) => void;
}) {
  const { ref, isDragging } = useSortable({ id: task.id, index, group: section.id, type: 'task', accept: 'task' });
  return (
    <div
      ref={ref}
      className={`${mode === 'board' ? 'card' : 'task-row'} ${task.completed ? 'completed' : ''} ${isDragging ? 'dragging' : ''} prio-edge-${task.priority}`}
      data-task-id={task.id}
      onClick={() => onOpen(task.id)}
    >
      <TaskCheck task={task} />
      <div className="task-body">
        <span className="task-title">{task.title}</span>
        <TaskMeta task={task} />
      </div>
      <DeleteTaskButton task={task} />
    </div>
  );
}

function SectionTitle({ section, canDelete }: { section: Section; canDelete: boolean }) {
  const act = useStore((s) => s.act);
  const [editing, setEditing] = useState(false);
  const count = section.taskIds.length;
  if (editing) {
    return (
      <input
        className="section-rename"
        autoFocus
        defaultValue={section.title}
        aria-label="Название колонки"
        onBlur={(e) => { act((d) => renameSection(d, section.id, e.target.value)); setEditing(false); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            e.currentTarget.value = section.title; // the blur that follows must not rename
            e.currentTarget.blur();
          }
        }}
      />
    );
  }
  return (
    <div className="section-head">
      <h3 onDoubleClick={() => setEditing(true)} title="Двойной клик — переименовать">
        {section.done && <CheckCircle2 size={15} className="done-icon" aria-label="Колонка выполненных" />}
        {section.title}
      </h3>
      <span className="section-count">{count}</span>
      <details className="menu">
        <summary className="icon-button small" aria-label={`Действия с колонкой «${section.title}»`}><MoreHorizontal size={16} /></summary>
        <div className="menu-list">
          <button onClick={(e) => { e.currentTarget.closest('details')!.open = false; setEditing(true); }}>Переименовать</button>
          {canDelete && (
            <button className="danger" onClick={() => act((d) => deleteSection(d, section.id))}>
              <Trash2 size={15} />Удалить колонку
            </button>
          )}
        </div>
      </details>
    </div>
  );
}

function SectionColumn({ section, taskIds, mode, canDelete, onOpen }: {
  section: Section; taskIds: string[]; mode: Mode; canDelete: boolean; onOpen: (id: string) => void;
}) {
  const tasks = useStore((s) => s.tasks);
  const [adding, setAdding] = useState(false);
  const { ref, isDropTarget } = useDroppable({ id: section.id, type: 'column', accept: 'task', collisionPriority: CollisionPriority.Low });
  return (
    <section className={`${mode === 'board' ? 'column' : 'list-section'} ${isDropTarget ? 'drop-target' : ''}`} aria-label={section.title}>
      <SectionTitle section={section} canDelete={canDelete} />
      <div ref={ref} className="drop-zone">
        {taskIds.map((id, index) => (
          <SortableTask key={id} task={tasks[id]} index={index} section={section} mode={mode} onOpen={onOpen} />
        ))}
      </div>
      {adding
        ? <AddTaskForm projectId={section.projectId} sectionId={section.id} onDone={() => setAdding(false)} />
        : <button className="add-inline" onClick={() => setAdding(true)}><Plus size={16} />Добавить задачу</button>}
    </section>
  );
}

function ProjectMenu({ project }: { project: Project }) {
  const act = useStore((s) => s.act);
  const [inbox] = useStore((s) => s.projects);
  if (project.inbox) return null;
  return (
    <details className="menu">
      <summary className="icon-button" aria-label="Действия с проектом"><MoreHorizontal size={18} /></summary>
      <div className="menu-list right">
        <div className="colors" role="group" aria-label="Цвет проекта">
          {PROJECT_COLORS.map((color) => (
            <button
              key={color}
              className={`swatch ${project.color === color ? 'selected' : ''}`}
              style={{ background: color }}
              aria-label={`Цвет ${color}`}
              onClick={() => act((d) => updateProject(d, project.id, { color }))}
            />
          ))}
        </div>
        <button
          className="danger"
          onClick={() => {
            if (!confirm(`Удалить проект «${project.name}» вместе с задачами?`)) return;
            act((d) => deleteProject(d, project.id));
            location.hash = href({ kind: 'project', id: inbox.id });
          }}
        >
          <Trash2 size={15} />Удалить проект
        </button>
      </div>
    </details>
  );
}

export function ProjectView({ project, onOpen }: { project: Project; onOpen: (id: string) => void }) {
  const state = useStore();
  const mode: Mode = state.viewMode[project.id] ?? 'list';
  const [newColumn, setNewColumn] = useState<string | null>(null);
  const before = useRef<Pick<Data, 'sections' | 'tasks'> | null>(null);

  const sections = state.sections.filter((s) => s.projectId === project.id);
  const hideDone = mode === 'list' && !state.showCompleted;
  const shown = hideDone ? sections.filter((s) => !s.done) : sections;
  const visibleIds = (s: Section, tasks: Data['tasks']) => (hideDone ? s.taskIds.filter((id) => !tasks[id].completed) : s.taskIds);
  const doneCount = sections.reduce((n, s) => n + s.taskIds.filter((id) => state.tasks[id].completed).length, 0);

  // The board passed to dnd-kit holds only visible tasks; hidden (completed) ones stay at the end of their section.
  function onDragOver(event: Parameters<typeof move>[1]) {
    const current = useStore.getState();
    const own = current.sections.filter((s) => shown.some((x) => x.id === s.id));
    const board = Object.fromEntries(own.map((s) => [s.id, visibleIds(s, current.tasks)]));
    const moved = move(board, event);
    if (moved === board) return;
    const full = Object.fromEntries(own.map((s) => [
      s.id, [...moved[s.id], ...s.taskIds.filter((id) => !board[s.id].includes(id))],
    ]));
    current.act((d) => applyBoard(d, full));
  }

  return (
    <div className={`view ${mode === 'board' ? 'board-view' : ''}`}>
      <header className="view-head">
        <h1>
          {!project.inbox && <i className="dot big" style={{ background: project.color }} />}
          {project.inbox ? project.name : (
            <input
              className="title-input"
              key={project.name}
              defaultValue={project.name}
              aria-label="Название проекта"
              onBlur={(e) => state.act((d) => updateProject(d, project.id, { name: e.target.value }))}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            />
          )}
        </h1>
        <div className="view-actions">
          {mode === 'list' && doneCount > 0 && (
            <label className="toggle">
              <input type="checkbox" checked={state.showCompleted} onChange={(e) => state.setShowCompleted(e.target.checked)} />
              Выполненные ({doneCount})
            </label>
          )}
          <div className="segmented" role="radiogroup" aria-label="Вид">
            <button role="radio" aria-checked={mode === 'list'} onClick={() => state.setViewMode(project.id, 'list')}><LayoutList size={16} />Список</button>
            <button role="radio" aria-checked={mode === 'board'} onClick={() => state.setViewMode(project.id, 'board')}><Columns3 size={16} />Доска</button>
          </div>
          <ProjectMenu project={project} />
        </div>
      </header>

      <DragDropProvider
        onDragStart={() => { before.current = { sections: useStore.getState().sections, tasks: useStore.getState().tasks }; }}
        onDragOver={onDragOver}
        onDragEnd={(event) => {
          if (event.canceled && before.current) useStore.setState(before.current);
          before.current = null;
        }}
      >
        <div className={mode === 'board' ? 'board' : 'list'}>
          {shown.map((section) => (
            <SectionColumn
              key={section.id}
              section={section}
              taskIds={visibleIds(section, state.tasks)}
              mode={mode}
              canDelete={canDeleteSection(state, section.id)}
              onOpen={onOpen}
            />
          ))}
          {newColumn === null
            ? <button className="add-column" onClick={() => setNewColumn('')}><Plus size={16} />{mode === 'board' ? 'Добавить колонку' : 'Добавить раздел'}</button>
            : (
              <form
                className="add-column-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  state.act((d) => addSection(d, project.id, newColumn, newId));
                  setNewColumn(null);
                }}
              >
                <input autoFocus value={newColumn} onChange={(e) => setNewColumn(e.target.value)} placeholder="Название колонки" aria-label="Название колонки"
                  onKeyDown={(e) => { if (e.key === 'Escape') setNewColumn(null); }} />
                <button className="button primary" type="submit">Добавить</button>
              </form>
            )}
        </div>
      </DragDropProvider>
    </div>
  );
}
