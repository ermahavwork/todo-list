import { useRef, useState, type ReactNode } from 'react';
import { ClipboardPaste, Database, Download, FileUp, Upload } from 'lucide-react';
import type { Data } from '../model';
import { href } from '../route';
import { newId, useStore } from '../store';
import {
  createTable, download, FIELD_NAMES, guessMapping, importTasks, parseBackup, parseCsv, readSpreadsheet, tasksToCsv,
  type Field, type Mapping,
} from '../workspace';
import { Modal } from './Dialogs';

export function FilePicker({ onRows, children }: { onRows: (name: string, rows: string[][]) => void; children: ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  return (
    <>
      <button className="button" onClick={() => input.current?.click()}>{children}</button>
      <input
        ref={input}
        type="file"
        hidden
        accept=".csv,.tsv,.txt,.xlsx"
        aria-label="Файл CSV или Excel"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          try {
            const rows = await readSpreadsheet(file);
            if (rows.length === 0) throw new Error('empty');
            setError('');
            onRows(file.name.replace(/\.[^.]+$/, ''), rows);
          } catch {
            setError(`Не удалось прочитать «${file.name}». Подходят файлы CSV и Excel (.xlsx) с данными на первом листе.`);
          }
        }}
      />
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

export function ImportDialog({ name, rows, initialTarget, onClose }: {
  name: string; rows: string[][]; initialTarget: 'tasks' | 'table'; onClose: () => void;
}) {
  const projects = useStore((s) => s.projects);
  const act = useStore((s) => s.act);
  const [hasHeader, setHasHeader] = useState(true);
  const [target, setTarget] = useState(initialTarget);
  const [projectId, setProjectId] = useState(projects[0].id);
  const width = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const header = hasHeader ? rows[0] : Array.from({ length: width }, (_, i) => `Колонка ${i + 1}`);
  const body = hasHeader ? rows.slice(1) : rows;
  const [mapping, setMapping] = useState<Mapping>(() => {
    const guessed = guessMapping(rows[0]);
    return guessed.title === undefined ? { ...guessed, title: 0 } : guessed;
  });

  const fieldOf = (column: number) => (Object.keys(mapping) as Field[]).find((f) => mapping[f] === column) ?? '';
  function setField(column: number, field: Field | '') {
    const next: Mapping = Object.fromEntries(Object.entries(mapping).filter(([, c]) => c !== column));
    if (field) next[field] = column;
    setMapping(next);
  }

  function run() {
    if (target === 'table') {
      act((d) => createTable(d, name, header, body, newId));
      location.hash = href({ kind: 'table', id: useStore.getState().tables[0].id });
    } else {
      act((d) => importTasks(d, body, mapping, projectId, newId).data);
      const first = body.find((r) => r[mapping.project ?? -1]?.trim());
      const goTo = first ? useStore.getState().projects.find((p) => p.name.toLowerCase() === first[mapping.project!].trim().toLowerCase())?.id : projectId;
      location.hash = href({ kind: 'project', id: goTo ?? projectId });
      useStore.getState().setViewMode(goTo ?? projectId, 'board');
    }
    onClose();
  }

  const count = body.filter((r) => (r[mapping.title ?? -1] ?? '').trim()).length;

  return (
    <Modal title={`Импорт: ${name}`} onClose={onClose} wide>
      <div className="import">
        <div className="import-options">
          <div className="segmented" role="radiogroup" aria-label="Куда загрузить">
            <button role="radio" aria-checked={target === 'tasks'} onClick={() => setTarget('tasks')}>Задачи</button>
            <button role="radio" aria-checked={target === 'table'} onClick={() => setTarget('table')}>Таблица</button>
          </div>
          <label className="toggle"><input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} />Первая строка — заголовки</label>
          {target === 'tasks' && (
            <label className="field-inline">
              Проект
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Проект для задач">
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          )}
        </div>
        {target === 'tasks' && (
          <p className="hint">
            Укажите, что лежит в каждой колонке. Колонка «Колонка / статус» раскладывает задачи по колонкам доски (недостающие создадутся),
            «Проект» — по проектам. Строки без названия пропускаются.
          </p>
        )}
        <div className="grid-wrap preview">
          <table className="grid">
            <thead>
              {target === 'tasks' && (
                <tr>
                  {header.map((_, column) => (
                    <th key={column}>
                      <select value={fieldOf(column)} aria-label={`Поле для колонки ${column + 1}`} onChange={(e) => setField(column, e.target.value as Field | '')}>
                        <option value="">— не загружать —</option>
                        {(Object.keys(FIELD_NAMES) as Field[]).map((f) => <option key={f} value={f}>{FIELD_NAMES[f]}</option>)}
                      </select>
                    </th>
                  ))}
                </tr>
              )}
              <tr>{header.map((h, i) => <th key={i} className="preview-head">{h}</th>)}</tr>
            </thead>
            <tbody>
              {body.slice(0, 6).map((row, r) => (
                <tr key={r}>{header.map((_, c) => <td key={c}>{row[c]}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        {body.length > 6 && <p className="hint">И ещё {body.length - 6} строк.</p>}
        <div className="modal-foot">
          <button className="button ghost" onClick={onClose}>Отмена</button>
          <button className="button primary" onClick={run} disabled={target === 'tasks' && count === 0}>
            {target === 'tasks' ? `Загрузить задачи: ${count}` : `Создать таблицу: ${body.length} строк`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function backup(state: Data) {
  const { projects, sections, tasks, notes, tables } = state;
  download(`zadachi-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ projects, sections, tasks, notes, tables }, null, 2), 'application/json');
}

export function DataView() {
  const state = useStore();
  const [imported, setImported] = useState<{ name: string; rows: string[][] } | null>(null);
  const [pasted, setPasted] = useState('');
  const [message, setMessage] = useState('');
  const restoreInput = useRef<HTMLInputElement>(null);

  return (
    <div className="view">
      <header className="view-head"><h1>Импорт и экспорт</h1></header>
      <div className="data-cards">
        <section className="data-card">
          <h2><FileUp size={18} />Загрузить из файла</h2>
          <p>CSV или Excel (.xlsx). Строки можно загрузить задачами — с раскладкой по проектам и колонкам доски — или отдельной таблицей.</p>
          <FilePicker onRows={(name, rows) => setImported({ name, rows })}><Upload size={16} />Выбрать файл</FilePicker>
        </section>

        <section className="data-card">
          <h2><ClipboardPaste size={18} />Вставить из Excel или Google Таблиц</h2>
          <p>Скопируйте диапазон ячеек и вставьте сюда.</p>
          <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={4} placeholder={'Название\tСрок\tСтатус\nКупить краску\t20.12.2026\tВ работе'} aria-label="Данные из таблицы" />
          <button className="button" disabled={!pasted.trim()} onClick={() => setImported({ name: 'Вставленные данные', rows: parseCsv(pasted) })}>Разобрать</button>
        </section>

        <section className="data-card">
          <h2><Download size={18} />Выгрузить</h2>
          <p>Все задачи одним файлом CSV: открывается в Excel, загружается обратно сюда же.</p>
          <div className="row-buttons">
            <button className="button" onClick={() => download(`zadachi-${new Date().toISOString().slice(0, 10)}.csv`, tasksToCsv(state), 'text/csv;charset=utf-8')}>
              <Download size={16} />Задачи в CSV
            </button>
          </div>
        </section>

        <section className="data-card">
          <h2><Database size={18} />Резервная копия</h2>
          <p>Все проекты, задачи, заметки и таблицы в одном файле JSON. Из него можно восстановить данные в другом браузере.</p>
          <div className="row-buttons">
            <button className="button" onClick={() => backup(state)}><Download size={16} />Скачать копию</button>
            <button className="button" onClick={() => restoreInput.current?.click()}><Upload size={16} />Восстановить</button>
          </div>
          <input ref={restoreInput} type="file" accept=".json" hidden aria-label="Файл резервной копии" onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const data = parseBackup(await file.text());
            if (!data) return setMessage('Это не файл резервной копии или он повреждён: данные не изменены.');
            if (!confirm('Заменить все текущие данные содержимым копии?')) return;
            const { projects, sections, tasks, notes, tables } = data;
            useStore.setState({ projects, sections, tasks, notes, tables });
            setMessage(`Восстановлено: задач ${Object.keys(tasks).length}, заметок ${notes.length}, таблиц ${tables.length}.`);
          }} />
          {message && <p className="hint" role="status">{message}</p>}
        </section>
      </div>
      {imported && <ImportDialog name={imported.name} rows={imported.rows} initialTarget="tasks" onClose={() => setImported(null)} />}
    </div>
  );
}
