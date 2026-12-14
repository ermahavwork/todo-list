import { useState } from 'react';
import { Pin, PinOff, Plus, StickyNote, Trash2 } from 'lucide-react';
import { newId, useStore } from '../store';
import { createNote, deleteNote, updateNote } from '../workspace';

const when = (ts: number) => new Date(ts).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function NotesView() {
  const notes = useStore((s) => s.notes);
  const act = useStore((s) => s.act);
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const list = notes
    .filter((n) => !q || `${n.title} ${n.body}`.toLowerCase().includes(q))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  const note = notes.find((n) => n.id === selectedId);

  function add() {
    act((d) => createNote(d, newId));
    setSelectedId(useStore.getState().notes[0].id);
  }

  return (
    <div className="view notes-view">
      <header className="view-head">
        <h1>Заметки</h1>
        <div className="view-actions"><button className="button primary" onClick={add}><Plus size={16} />Новая заметка</button></div>
      </header>
      <div className="notes">
        <div className={`notes-list ${note ? 'has-selection' : ''}`}>
          <input type="search" className="notes-search" placeholder="Найти в заметках" aria-label="Найти в заметках" value={query} onChange={(e) => setQuery(e.target.value)} />
          {list.length === 0 && <p className="empty-state">{q ? 'Ничего не найдено.' : 'Заметок пока нет.'}</p>}
          {list.map((n) => (
            <button key={n.id} className={`note-item ${n.id === selectedId ? 'active' : ''}`} onClick={() => setSelectedId(n.id)}>
              <strong>{n.pinned && <Pin size={13} />}{n.title || 'Без названия'}</strong>
              <span>{n.body.slice(0, 90) || 'Пустая заметка'}</span>
              <small>{when(n.updatedAt)}</small>
            </button>
          ))}
        </div>
        {note ? (
          <article className="note-editor" key={note.id}>
            <div className="note-toolbar">
              <button className="link-button back" onClick={() => setSelectedId(null)}>← Все заметки</button>
              <small>Изменена {when(note.updatedAt)}</small>
              <span className="spacer" />
              <button className="icon-button" aria-label={note.pinned ? 'Открепить' : 'Закрепить'} title={note.pinned ? 'Открепить' : 'Закрепить'}
                onClick={() => act((d) => updateNote(d, note.id, { pinned: !note.pinned }))}>
                {note.pinned ? <PinOff size={17} /> : <Pin size={17} />}
              </button>
              <button className="icon-button" aria-label="Удалить заметку" onClick={() => {
                if (!confirm('Удалить заметку?')) return;
                act((d) => deleteNote(d, note.id));
                setSelectedId(null);
              }}><Trash2 size={17} /></button>
            </div>
            <input className="note-title" defaultValue={note.title} placeholder="Заголовок" aria-label="Заголовок заметки" autoFocus={!note.title}
              onChange={(e) => act((d) => updateNote(d, note.id, { title: e.target.value }))} />
            <textarea className="note-body" defaultValue={note.body} placeholder="Текст заметки…" aria-label="Текст заметки"
              onChange={(e) => act((d) => updateNote(d, note.id, { body: e.target.value }))} />
          </article>
        ) : (
          <div className="note-empty"><StickyNote size={40} /><p>Выберите заметку слева или создайте новую.</p></div>
        )}
      </div>
    </div>
  );
}
