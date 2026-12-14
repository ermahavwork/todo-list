import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { addDays, formatDue, monthGrid, todayISO } from '../model';

interface Props {
  due: string | null;
  time: string | null;
  onChange: (due: string | null, time: string | null) => void;
  disabled?: boolean;
}

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const TIMES = ['09:00', '12:00', '15:00', '18:00', '20:00'];

export const monthTitle = (iso: string) => {
  const text = new Date(`${iso.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return text.charAt(0).toUpperCase() + text.slice(1).replace(' г.', '');
};

export const shiftMonth = (iso: string, months: number) => {
  const d = new Date(`${iso.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
};

function nextWeekday(today: string, target: number) {
  const current = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(today, (target - current + 7) % 7 || 7);
}

export function DatePicker({ due, time, onChange, disabled }: Props) {
  const today = todayISO();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(due ?? today);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Fixed position next to the button, so the panel is not cut by scrolling dialogs; flips up near the bottom.
  useLayoutEffect(() => {
    if (!open || !button.current || !panel.current) return;
    const rect = button.current.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = panel.current;
    const below = rect.bottom + 6 + height <= innerHeight;
    setPosition({
      top: below ? rect.bottom + 6 : Math.max(8, rect.top - height - 6),
      left: Math.min(Math.max(8, rect.left), innerWidth - width - 8),
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    // Capture phase: Escape closes only the calendar, not the dialog under it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const pick = (date: string | null, keepOpen = false) => {
    onChange(date, date ? time : null);
    if (!keepOpen) setOpen(false);
  };
  const label = due ? formatDue(due, today, time) : null;

  return (
    <>
      <button
        ref={button}
        type="button"
        className={`date-button ${label ? label.tone : ''}`}
        disabled={disabled}
        title={disabled ? 'Задано в тексте' : undefined}
        aria-label={label ? `Срок: ${label.text}` : 'Выбрать срок'}
        aria-expanded={open}
        onClick={() => { setMonth(due ?? today); setOpen((v) => !v); }}
      >
        <Calendar size={15} />
        {label ? label.text : 'Срок'}
      </button>
      {open && createPortal(
        <div ref={panel} className="date-panel" role="dialog" aria-label="Выбор срока" style={position}>
          <div className="date-quick">
            <button type="button" onClick={() => pick(today)}>Сегодня</button>
            <button type="button" onClick={() => pick(addDays(today, 1))}>Завтра</button>
            <button type="button" onClick={() => pick(nextWeekday(today, 5))}>В субботу</button>
            <button type="button" onClick={() => pick(nextWeekday(today, 0))}>След. понедельник</button>
            {due && <button type="button" className="danger" onClick={() => pick(null)}><X size={14} />Без срока</button>}
          </div>

          <div className="month-nav">
            <strong>{monthTitle(month)}</strong>
            <button type="button" className="icon-button small" aria-label="Предыдущий месяц" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
            <button type="button" className="icon-button small" aria-label="Следующий месяц" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
          </div>
          <div className="mini-month" role="grid">
            {WEEKDAYS.map((d) => <span key={d} className="mini-weekday">{d}</span>)}
            {monthGrid(month).map((date) => (
              <button
                key={date}
                type="button"
                className={[
                  'mini-day',
                  date.slice(0, 7) !== month.slice(0, 7) && 'other',
                  date === today && 'today',
                  date === due && 'selected',
                  date < today && 'past',
                ].filter(Boolean).join(' ')}
                aria-label={new Date(`${date}T00:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}
                aria-pressed={date === due}
                onClick={() => pick(date, true)}
              >
                {Number(date.slice(8))}
              </button>
            ))}
          </div>

          <div className="time-row">
            <Clock size={15} />
            <input
              type="time"
              aria-label="Время"
              value={time ?? ''}
              onChange={(e) => onChange(due ?? today, e.target.value || null)}
            />
            {TIMES.map((t) => (
              <button key={t} type="button" className={`time-chip ${time === t ? 'selected' : ''}`} onClick={() => onChange(due ?? today, t)}>{t}</button>
            ))}
            {time && <button type="button" className="time-chip" onClick={() => onChange(due, null)}>Без времени</button>}
          </div>
          <div className="date-foot">
            <button type="button" className="button primary" onClick={() => setOpen(false)}>Готово</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
