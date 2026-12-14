import { useEffect, useState } from 'react';
import { Calendar, Flag, Hash, ListChecks, Tag, Trash2, X } from 'lucide-react';
import { addDays, moveTaskToProject, moveTaskToSection, todayISO, updateTask, type Priority, type Task } from '../model';
import { newId, removeTask, useStore } from '../store';
import { PRIORITY_NAMES, TaskCheck } from './TaskBits';

export function TaskEditor({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const task = useStore((s) => s.tasks[taskId]);
  const projects = useStore((s) => s.projects);
  const sections = useStore((s) => s.sections);
  const act = useStore((s) => s.act);
  const [label, setLabel] = useState('');
  const [subtask, setSubtask] = useState('');

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => { if (!task) onClose(); }, [task, onClose]);
  if (!task) return null;

  const patch = (change: Partial<Task>) => act((d) => updateTask(d, taskId, change));
  const section = sections.find((s) => s.taskIds.includes(taskId));
  const today = todayISO();

  function addLabel(event: React.FormEvent) {
    event.preventDefault();
    const value = label.trim().replace(/^@/, '');
    if (value && !task.labels.includes(value)) patch({ labels: [...task.labels, value] });
    setLabel('');
  }

  function addSubtask(event: React.FormEvent) {
    event.preventDefault();
    if (!subtask.trim()) return;
    patch({ subtasks: [...task.subtasks, { id: newId(), title: subtask.trim(), done: false }] });
    setSubtask('');
  }

  return (
    <div className="backdrop drawer-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Задача">
        <header className="drawer-head">
          <span className="crumb">
            <i className="dot" style={{ background: projects.find((p) => p.id === task.projectId)?.color }} />
            {projects.find((p) => p.id === task.projectId)?.name} / {section?.title}
          </span>
          <button className="icon-button" aria-label="Закрыть" onClick={onClose}><X size={18} /></button>
        </header>

        <div className="drawer-title">
          <TaskCheck task={task} />
          <textarea
            key={`t-${taskId}`}
            className="title-area"
            defaultValue={task.title}
            aria-label="Название"
            rows={1}
            onChange={(e) => patch({ title: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
          />
        </div>
        <textarea
          key={`d-${taskId}`}
          className="description"
          defaultValue={task.description}
          placeholder="Описание"
          aria-label="Описание"
          rows={4}
          onChange={(e) => patch({ description: e.target.value })}
        />

        <div className="fields">
          <label className="field">
            <span><Hash size={15} />Проект</span>
            <select value={task.projectId} onChange={(e) => act((d) => moveTaskToProject(d, taskId, e.target.value))}>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span><ListChecks size={15} />Колонка</span>
            <select value={section?.id} onChange={(e) => act((d) => moveTaskToSection(d, taskId, e.target.value))}>
              {sections.filter((s) => s.projectId === task.projectId).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          </label>
          <div className="field">
            <span><Calendar size={15} />Срок</span>
            <div className="field-row">
              <input type="date" value={task.due ?? ''} aria-label="Срок" onChange={(e) => patch({ due: e.target.value || null })} />
              <button className="chip-button" onClick={() => patch({ due: today })}>Сегодня</button>
              <button className="chip-button" onClick={() => patch({ due: addDays(today, 1) })}>Завтра</button>
              {task.due && <button className="chip-button" onClick={() => patch({ due: null })}>Без срока</button>}
            </div>
          </div>
          <div className="field">
            <span><Flag size={15} />Приоритет</span>
            <div className="field-row" role="radiogroup" aria-label="Приоритет">
              {([1, 2, 3, 4] as Priority[]).map((p) => (
                <button key={p} role="radio" aria-checked={task.priority === p} className={`prio-button prio-${p}`} onClick={() => patch({ priority: p })} title={PRIORITY_NAMES[p]}>
                  <Flag size={14} />P{p}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span><Tag size={15} />Метки</span>
            <div className="field-row wrap">
              {task.labels.map((l) => (
                <span key={l} className="chip">
                  @{l}
                  <button aria-label={`Убрать метку ${l}`} onClick={() => patch({ labels: task.labels.filter((x) => x !== l) })}><X size={12} /></button>
                </span>
              ))}
              <form onSubmit={addLabel}>
                <input className="chip-input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="+ метка" aria-label="Новая метка" />
              </form>
            </div>
          </div>
        </div>

        <section className="subtasks">
          <h3>Подзадачи {task.subtasks.length > 0 && <small>{task.subtasks.filter((s) => s.done).length} из {task.subtasks.length}</small>}</h3>
          {task.subtasks.length > 0 && (
            <progress value={task.subtasks.filter((s) => s.done).length} max={task.subtasks.length} />
          )}
          {task.subtasks.map((s) => (
            <div key={s.id} className={`subtask ${s.done ? 'completed' : ''}`}>
              <input
                type="checkbox"
                checked={s.done}
                aria-label={s.title}
                onChange={() => patch({ subtasks: task.subtasks.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })}
              />
              <span>{s.title}</span>
              <button className="icon-button small hover-only" aria-label={`Удалить подзадачу «${s.title}»`} onClick={() => patch({ subtasks: task.subtasks.filter((x) => x.id !== s.id) })}>
                <X size={14} />
              </button>
            </div>
          ))}
          <form onSubmit={addSubtask}>
            <input className="subtask-input" value={subtask} onChange={(e) => setSubtask(e.target.value)} placeholder="Добавить подзадачу и нажать Enter" aria-label="Новая подзадача" />
          </form>
        </section>

        <footer className="drawer-foot">
          <small>Создана {new Date(task.createdAt).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</small>
          <button className="button danger" onClick={() => removeTask(taskId)}><Trash2 size={15} />Удалить задачу</button>
        </footer>
      </aside>
    </div>
  );
}
