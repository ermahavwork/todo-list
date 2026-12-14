import { AlignLeft, Calendar, ListChecks, Trash2 } from 'lucide-react';
import { formatDue, todayISO, type Task } from '../model';
import { removeTask, useStore } from '../store';
import { toggleTask } from '../model';

export const PRIORITY_NAMES = { 1: 'Высокий', 2: 'Средний', 3: 'Низкий', 4: 'Без приоритета' } as const;

export function TaskCheck({ task }: { task: Task }) {
  const act = useStore((s) => s.act);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={task.completed}
      aria-label={task.title}
      className={`check p${task.priority}`}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        act((d) => toggleTask(d, task.id));
      }}
    />
  );
}

export function TaskMeta({ task, showProject }: { task: Task; showProject?: boolean }) {
  const project = useStore((s) => s.projects.find((p) => p.id === task.projectId));
  const due = task.due ? formatDue(task.due, todayISO(), task.time) : null;
  const doneSubtasks = task.subtasks.filter((s) => s.done).length;
  const hasMeta = due || task.subtasks.length || task.labels.length || task.description || showProject;
  if (!hasMeta) return null;
  return (
    <div className="meta">
      {due && <span className={`due ${task.completed ? '' : due.tone}`}><Calendar size={13} />{due.text}</span>}
      {task.description && <span className="meta-icon" title="Есть описание"><AlignLeft size={13} /></span>}
      {task.subtasks.length > 0 && (
        <span className="meta-icon"><ListChecks size={13} />{doneSubtasks}/{task.subtasks.length}</span>
      )}
      {task.labels.map((label) => <a key={label} className="label" href={`#/label/${encodeURIComponent(label)}`} onClick={(e) => e.stopPropagation()}>@{label}</a>)}
      {showProject && project && <span className="meta-project"><i style={{ background: project.color }} />{project.name}</span>}
    </div>
  );
}

export function DeleteTaskButton({ task }: { task: Task }) {
  return (
    <button
      type="button"
      className="icon-button hover-only"
      aria-label={`Удалить «${task.title}»`}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        removeTask(task.id);
      }}
    >
      <Trash2 size={16} />
    </button>
  );
}

export function TaskRow({ task, onOpen, showProject }: { task: Task; onOpen: (id: string) => void; showProject?: boolean }) {
  return (
    <div className={`task-row ${task.completed ? 'completed' : ''}`} onClick={() => onOpen(task.id)}>
      <TaskCheck task={task} />
      <div className="task-body">
        <span className="task-title">{task.title}</span>
        <TaskMeta task={task} showProject={showProject} />
      </div>
      <DeleteTaskButton task={task} />
    </div>
  );
}
