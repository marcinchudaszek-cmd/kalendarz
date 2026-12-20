import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { format } from 'date-fns';
import { pl } from 'date-fns/locale';
import { CalendarEvent, Category, REMINDER_OPTIONS } from '../types';
import { parseTicketEmail, TicketEvent } from '../tickets/parseTicket';
import { cn } from '../utils/cn';

interface TicketImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
  onAdd: (events: CalendarEvent[]) => void;
  makeId: () => string;
}

/** Koncert zwykle trwa ok. 3 godzin — tyle zajmie w kalendarzu. */
const DURATION_MIN = 180;

function defaultCategory(categories: Category[]): string {
  return (
    categories.find((c) => c.id === 'social')?.id ??
    categories.find((c) => /towarzysk|rozrywk|koncert/i.test(c.name))?.id ??
    categories.find((c) => c.id === 'personal')?.id ??
    categories[0]?.id ??
    'personal'
  );
}

export function ticketToEvent(t: TicketEvent, categoryId: string, reminderMinutes: number | null, id: string): CalendarEvent {
  const start = t.start;
  const end = t.allDay
    ? new Date(start.getFullYear(), start.getMonth(), start.getDate(), 23, 59)
    : new Date(start.getTime() + DURATION_MIN * 60000);
  return {
    id,
    title: t.title,
    start,
    end,
    allDay: t.allDay,
    categoryId,
    location: t.place,
    description: ['Bilet' + (t.seller ? ` (${t.seller})` : ''), ...t.details].join('\n'),
    reminderMinutes,
  };
}

export const TicketImportModal: React.FC<TicketImportModalProps> = ({ isOpen, onClose, categories, onAdd, makeId }) => {
  const [text, setText] = useState('');
  const [categoryId, setCategoryId] = useState(() => defaultCategory(categories));
  const [reminder, setReminder] = useState<number | null>(1440);
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const [clipboardError, setClipboardError] = useState(false);

  const found = useMemo(() => parseTicketEmail(text), [text]);
  const chosen = found.filter((_, i) => !skipped.has(i));

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => setSkipped(new Set()), [text]);

  if (!isOpen) return null;

  const pasteFromClipboard = async () => {
    setClipboardError(false);
    try {
      const t = await navigator.clipboard.readText();
      if (t) setText(t);
      else setClipboardError(true);
    } catch {
      setClipboardError(true);
    }
  };

  const add = () => {
    if (chosen.length === 0) return;
    onAdd(chosen.map((t) => ticketToEvent(t, categoryId, reminder, makeId())));
    setText('');
    onClose();
  };

  const fieldClass =
    'w-full px-2 py-1.5 text-sm border border-gray-200 dark:border-gray-600 rounded-lg focus:border-blue-500 outline-none bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-100';

  return createPortal(
    <div className="modal-frame fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bilet-tytul"
        className="relative bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md mx-4 max-h-full overflow-y-auto animate-in"
      >
        <div className="h-2 bg-amber-500" />
        <div className="p-6">
          <h2 id="bilet-tytul" className="text-lg font-semibold text-gray-800 dark:text-gray-100">
            Dodaj bilet z maila
          </h2>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
            Skopiuj treść potwierdzenia zakupu (np. z Eventim) i wklej ją tutaj. Kalendarz sam znajdzie nazwę,
            datę, godzinę i miejsce. Tekst jest czytany tylko na tym urządzeniu i nigdzie nie jest wysyłany.
          </p>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            placeholder="Wklej tutaj treść maila z potwierdzeniem…"
            aria-label="Treść maila z potwierdzeniem"
            className={cn(fieldClass, 'mt-3 resize-y')}
          />
          <div className="mt-1 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={pasteFromClipboard}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Wklej ze schowka
            </button>
            {text && (
              <button type="button" onClick={() => setText('')} className="text-xs text-gray-500 hover:underline">
                Wyczyść
              </button>
            )}
          </div>
          {clipboardError && (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Nie udało się odczytać schowka — przytrzymaj pole i wybierz „Wklej”.
            </p>
          )}

          {text.trim() && found.length === 0 && (
            <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">
              Nie znalazłem daty wydarzenia. Upewnij się, że wklejony tekst zawiera linijkę z datą (np. „Datum:” albo
              „Data:”).
            </p>
          )}

          {found.length > 0 && (
            <div className="mt-3 space-y-2">
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Znalezione ({found.length})
              </p>
              {found.map((t, i) => (
                <label
                  key={`${t.title}-${t.start.getTime()}`}
                  className="relative flex gap-3 p-3 rounded-xl border border-gray-200 dark:border-gray-600 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={!skipped.has(i)}
                    onChange={() =>
                      setSkipped((s) => {
                        const n = new Set(s);
                        if (n.has(i)) n.delete(i);
                        else n.add(i);
                        return n;
                      })
                    }
                    className="mt-1 accent-amber-500"
                  />
                  <span className="min-w-0">
                    <span className="block font-medium text-gray-800 dark:text-gray-100 break-words">{t.title}</span>
                    <span className="block text-sm text-gray-600 dark:text-gray-300">
                      {format(t.start, t.allDay ? 'EEEE, d MMMM yyyy' : "EEEE, d MMMM yyyy 'o' HH:mm", { locale: pl })}
                    </span>
                    {t.place && <span className="block text-xs text-gray-500 dark:text-gray-400 break-words">{t.place}</span>}
                    {t.details.map((d) => (
                      <span key={d} className="block text-xs text-gray-500 dark:text-gray-400 break-words">
                        {d}
                      </span>
                    ))}
                  </span>
                </label>
              ))}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="text-xs text-gray-500 dark:text-gray-400">
                  Przypomnienie
                  <select
                    value={reminder === null ? '' : String(reminder)}
                    onChange={(e) => setReminder(e.target.value === '' ? null : Number(e.target.value))}
                    className={cn(fieldClass, 'mt-1')}
                  >
                    {REMINDER_OPTIONS.map((o) => (
                      <option key={o.label} value={o.value === null ? '' : String(o.value)}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-gray-500 dark:text-gray-400">
                  Kategoria
                  <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={cn(fieldClass, 'mt-1')}>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
            >
              Anuluj
            </button>
            <button
              type="button"
              onClick={add}
              disabled={chosen.length === 0}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-40"
            >
              {chosen.length > 1 ? `Dodaj ${chosen.length} do kalendarza` : 'Dodaj do kalendarza'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
