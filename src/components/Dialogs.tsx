import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { restoreTask } from '../model';
import { useStore } from '../store';
import { AddTaskForm } from './AddTaskForm';

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-button" aria-label="Закрыть" onClick={onClose}><X size={18} /></button>
        </header>
        {children}
      </div>
    </div>
  );
}

export function AddTaskDialog({ projectId, due, time, onClose }: { projectId: string; due: string | null; time: string | null; onClose: () => void }) {
  return (
    <Modal title="Новая задача" onClose={onClose}>
      <AddTaskForm projectId={projectId} due={due} time={time} chooseProject onDone={onClose} />
    </Modal>
  );
}

export function UndoToast() {
  const removed = useStore((s) => s.lastRemoved);
  const setLastRemoved = useStore((s) => s.setLastRemoved);
  const act = useStore((s) => s.act);

  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setLastRemoved(null), 6000);
    return () => clearTimeout(timer);
  }, [removed, setLastRemoved]);

  if (!removed) return null;
  return (
    <div className="toast" role="status">
      <span>Задача «{removed.task.title}» удалена</span>
      <button
        className="button ghost"
        onClick={() => {
          act((d) => restoreTask(d, removed));
          setLastRemoved(null);
        }}
      >
        Отменить
      </button>
    </div>
  );
}
