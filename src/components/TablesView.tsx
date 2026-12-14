import { useState } from 'react';
import { ArrowLeft, Download, FileUp, ListChecks, Plus, Table2, Trash2, X } from 'lucide-react';
import { href } from '../route';
import { newId, useStore } from '../store';
import { createTable, deleteTable, download, tableEdit, type TableEdit } from '../workspace';
import Papa from 'papaparse';
import { ImportDialog, FilePicker } from './DataView';

const when = (ts: number) => new Date(ts).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function TablesView() {
  const tables = useStore((s) => s.tables);
  const act = useStore((s) => s.act);
  const [imported, setImported] = useState<{ name: string; rows: string[][] } | null>(null);

  function add() {
    act((d) => createTable(d, 'Новая таблица', ['Колонка 1', 'Колонка 2', 'Колонка 3'], [['', '', '']], newId));
    location.hash = href({ kind: 'table', id: useStore.getState().tables[0].id });
  }

  return (
    <div className="view">
      <header className="view-head">
        <h1>Таблицы</h1>
        <div className="view-actions">
          <FilePicker onRows={(name, rows) => setImported({ name, rows })}><FileUp size={16} />Из CSV / Excel</FilePicker>
          <button className="button primary" onClick={add}><Plus size={16} />Новая таблица</button>
        </div>
      </header>
      {tables.length === 0 && <p className="empty-state">Таблиц пока нет. Создайте новую или загрузите файл CSV или Excel.</p>}
      <div className="table-cards">
        {tables.map((t) => (
          <a key={t.id} className="table-card" href={href({ kind: 'table', id: t.id })}>
            <Table2 size={20} />
            <strong>{t.name}</strong>
            <span>{t.columns.length} колонок · {t.rows.length} строк</span>
            <small>Изменена {when(t.updatedAt)}</small>
          </a>
        ))}
      </div>
      {imported && <ImportDialog name={imported.name} rows={imported.rows} initialTarget="table" onClose={() => setImported(null)} />}
    </div>
  );
}

export function TableView({ tableId }: { tableId: string }) {
  const table = useStore((s) => s.tables.find((t) => t.id === tableId));
  const act = useStore((s) => s.act);
  const [toTasks, setToTasks] = useState(false);

  if (!table) return <div className="view"><p className="empty-state">Таблица не найдена. <a href={href({ kind: 'tables' })}>Все таблицы</a></p></div>;
  const edit = (change: TableEdit) => act((d) => tableEdit(d, tableId, change));

  return (
    <div className="view table-view">
      <header className="view-head">
        <h1>
          <a className="icon-button" href={href({ kind: 'tables' })} aria-label="Все таблицы"><ArrowLeft size={18} /></a>
          <input className="title-input" key={table.name} defaultValue={table.name} aria-label="Название таблицы"
            onBlur={(e) => edit({ type: 'rename', name: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </h1>
        <div className="view-actions">
          <button className="button" onClick={() => setToTasks(true)}><ListChecks size={16} />Сделать задачи из строк</button>
          <button className="button" onClick={() => download(`${table.name}.csv`, Papa.unparse({ fields: table.columns, data: table.rows }, { escapeFormulae: true }), 'text/csv;charset=utf-8')}>
            <Download size={16} />CSV
          </button>
          <button className="icon-button" aria-label="Удалить таблицу" onClick={() => {
            if (!confirm(`Удалить таблицу «${table.name}»?`)) return;
            act((d) => deleteTable(d, tableId));
            location.hash = href({ kind: 'tables' });
          }}><Trash2 size={17} /></button>
        </div>
      </header>

      <div className="grid-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th className="row-num">#</th>
              {table.columns.map((name, column) => (
                <th key={column}>
                  <div className="th">
                    <input value={name} aria-label={`Название колонки ${column + 1}`} onChange={(e) => edit({ type: 'renameColumn', column, name: e.target.value })} />
                    {table.columns.length > 1 && (
                      <button className="icon-button small hover-only" aria-label={`Удалить колонку «${name}»`} onClick={() => edit({ type: 'deleteColumn', column })}><X size={13} /></button>
                    )}
                  </div>
                </th>
              ))}
              <th className="add-col">
                <button className="icon-button small" aria-label="Добавить колонку" onClick={() => edit({ type: 'addColumn', name: `Колонка ${table.columns.length + 1}` })}><Plus size={15} /></button>
              </th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, r) => (
              <tr key={r}>
                <td className="row-num">{r + 1}</td>
                {row.map((value, column) => (
                  <td key={column}>
                    <input value={value} aria-label={`Строка ${r + 1}, ${table.columns[column]}`} onChange={(e) => edit({ type: 'setCell', row: r, column, value: e.target.value })} />
                  </td>
                ))}
                <td className="add-col">
                  <button className="icon-button small hover-only" aria-label={`Удалить строку ${r + 1}`} onClick={() => edit({ type: 'deleteRow', row: r })}><X size={13} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button className="add-inline" onClick={() => edit({ type: 'addRow' })}><Plus size={16} />Добавить строку</button>
      </div>
      {toTasks && <ImportDialog name={table.name} rows={[table.columns, ...table.rows]} initialTarget="tasks" onClose={() => setToTasks(false)} />}
    </div>
  );
}
