import { useState } from 'react';
import { Calendar, Flag, Hash, Tag } from 'lucide-react';
import { addTask, formatDue, todayISO, type Priority } from '../model';
import { parseQuickAdd } from '../quickAdd';
import { newId, useStore } from '../store';
import { PRIORITY_NAMES } from './TaskBits';
import { DatePicker } from './DatePicker';

interface Props {
  projectId: string;
  sectionId?: string;
  due?: string | null;
  time?: string | null;
  autoFocus?: boolean;
  chooseProject?: boolean;
  onDone: () => void;
}

export function AddTaskForm({ projectId, sectionId, due = null, time = null, autoFocus = true, chooseProject, onDone }: Props) {
  const projects = useStore((s) => s.projects);
  const act = useStore((s) => s.act);
  const [text, setText] = useState('');
  const [description, setDescription] = useState('');
  const [when, setWhen] = useState({ due, time });
  const [priority, setPriority] = useState<Priority>(4);
  const [project, setProject] = useState(projectId);

  const today = todayISO();
  const parsed = parseQuickAdd(text, projects, today);
  const finalDue = parsed.due ?? when.due;
  const finalTime = parsed.time ?? (parsed.due ? null : when.time);
  const finalPriority = parsed.priority ?? priority;
  const finalProject = parsed.projectId ?? project;
  const parsedProject = parsed.projectId ? projects.find((p) => p.id === parsed.projectId) : null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!parsed.title.trim()) return;
    act((d) => addTask(d, {
      title: parsed.title,
      description,
      projectId: finalProject,
      sectionId: finalProject === projectId ? sectionId : undefined,
      due: finalDue,
      time: finalTime,
      priority: finalPriority,
      labels: parsed.labels,
    }, newId));
    setText('');
    setDescription('');
  }

  return (
    <form
      className="add-form"
      onSubmit={submit}
      onKeyDown={(event) => { if (event.key === 'Escape') onDone(); }}
    >
      <input
        className="add-title"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Название задачи, например: Купить молоко завтра p1 @магазин"
        aria-label="Название задачи"
        autoFocus={autoFocus}
        maxLength={300}
      />
      <input
        className="add-description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Описание"
        aria-label="Описание"
      />
      {(parsed.due || parsed.priority || parsedProject || parsed.labels.length > 0) && (
        <div className="parsed" aria-live="polite">
          {parsed.due && <span className="chip"><Calendar size={13} />{formatDue(parsed.due, today, parsed.time).text}</span>}
          {parsed.priority && <span className={`chip prio-${parsed.priority}`}><Flag size={13} />{PRIORITY_NAMES[parsed.priority]}</span>}
          {parsedProject && <span className="chip"><Hash size={13} />{parsedProject.name}</span>}
          {parsed.labels.map((l) => <span key={l} className="chip"><Tag size={13} />{l}</span>)}
        </div>
      )}
      <div className="add-controls">
        <DatePicker due={finalDue} time={finalTime} disabled={!!parsed.due} onChange={(d, t) => setWhen({ due: d, time: t })} />
        <label className="field-inline">
          <Flag size={15} className={`prio-${finalPriority}`} />
          <select value={finalPriority} disabled={!!parsed.priority} onChange={(e) => setPriority(Number(e.target.value) as Priority)} aria-label="Приоритет">
            {([1, 2, 3, 4] as const).map((p) => <option key={p} value={p}>{PRIORITY_NAMES[p]}</option>)}
          </select>
        </label>
        {chooseProject && (
          <label className="field-inline">
            <Hash size={15} />
            <select value={finalProject} disabled={!!parsed.projectId} onChange={(e) => setProject(e.target.value)} aria-label="Проект">
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        <span className="spacer" />
        <button type="button" className="button ghost" onClick={onDone}>Отмена</button>
        <button type="submit" className="button primary" disabled={!parsed.title.trim()}>Добавить задачу</button>
      </div>
    </form>
  );
}
