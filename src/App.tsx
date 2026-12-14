import { useEffect, useState } from 'react';
import { Menu, Plus } from 'lucide-react';
import { useSaveFailed, useStore } from './store';
import { useRoute } from './route';
import { todayISO } from './model';
import { Sidebar } from './components/Sidebar';
import { ProjectView } from './components/ProjectView';
import { SmartView } from './components/SmartView';
import { TaskEditor } from './components/TaskEditor';
import { AddTaskDialog, UndoToast } from './components/Dialogs';
import { NotesView } from './components/NotesView';
import { TablesView, TableView } from './components/TablesView';
import { DataView } from './components/DataView';
import { CalendarView } from './components/CalendarView';

function useTheme() {
  const theme = useStore((s) => s.theme);
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
}

export function App() {
  useTheme();
  const route = useRoute();
  const projects = useStore((s) => s.projects);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  // Open quick add dialog, with a date and time when it comes from the calendar.
  const [adding, setAdding] = useState<{ due: string | null; time: string | null } | null>(null);
  const saveFailed = useSaveFailed();

  useEffect(() => setMenuOpen(false), [route]);

  // "q" opens quick add.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement).closest('input, textarea, select, [contenteditable]');
      if (event.key === 'q' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        setAdding({ due: null, time: null });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const project = route.kind === 'project' ? projects.find((p) => p.id === route.id) : undefined;
  const defaultProjectId = project?.id ?? projects[0].id;

  return (
    <div className="app">
      <Sidebar open={menuOpen} route={route} onAdd={() => setAdding({ due: null, time: null })} onClose={() => setMenuOpen(false)} />
      <main className="main">
        {saveFailed && (
          <p className="save-error" role="alert">
            Браузер не даёт сохранить изменения: хранилище переполнено или запрещено. Всё работает, но после перезагрузки
            последние изменения пропадут. Скачайте резервную копию в разделе «Импорт и экспорт».
          </p>
        )}
        <div className="mobile-bar">
          <button className="icon-button" aria-label="Меню" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
          <button className="icon-button" aria-label="Добавить задачу" onClick={() => setAdding({ due: null, time: null })}><Plus size={20} /></button>
        </div>
        {(() => {
          switch (route.kind) {
            case 'notes': return <NotesView />;
            case 'tables': return <TablesView />;
            case 'table': return <TableView key={route.id} tableId={route.id} />;
            case 'data': return <DataView />;
            case 'upcoming': return <CalendarView onOpen={setEditingId} onAdd={(due, time) => setAdding({ due, time })} />;
            case 'project':
              return project
                ? <ProjectView key={project.id} project={project} onOpen={setEditingId} />
                : <SmartView route={{ kind: 'today' }} onOpen={setEditingId} />;
            default: return <SmartView route={route} onOpen={setEditingId} />;
          }
        })()}
      </main>
      {editingId && <TaskEditor taskId={editingId} onClose={() => setEditingId(null)} />}
      {adding && (
        <AddTaskDialog
          projectId={defaultProjectId}
          due={adding.due ?? (route.kind === 'today' ? todayISO() : null)}
          time={adding.time}
          onClose={() => setAdding(null)}
        />
      )}
      <UndoToast />
    </div>
  );
}
