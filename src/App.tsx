import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { ViewMode, CalendarEvent, Category, ReminderSettings } from './types';
import { generateId, cleanLoadedEvents, dedupeCategories } from './data';
import {
  DEFAULT_CATEGORIES,
  hydrateCategories,
  dehydrateCategories,
} from './categoryColors';
import {
  loadEvents,
  saveEvents,
  loadSettings,
  saveSettings,
  loadCategories,
  saveCategories,
  loadHolidaySettings,
  saveHolidaySettings,
  loadView,
  saveView,
  wasNotificationSetupDone,
  markNotificationSetupDone,
} from './storage';
import { getNotificationPermission, requestNotificationPermission } from './utils/notifications';
import { loadCustomSound, stopCustomSound } from './utils/customSound';
import { holidayEvents, HolidaySettings, HOLIDAY_CATEGORY, HOLIDAY_CATEGORY_ID } from './holidays';
import { useReminders } from './hooks/useReminders';
import { playReminderSound, unlockAudioOnFirstGesture } from './utils/sound';
import { showSystemNotification } from './utils/notifications';
import {
  format,
  parseDayInput,
  startOfDay,
  endOfDay,
  addDays,
  subDays,
  shiftByView,
  getViewRange,
} from './calendarUtils';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useTheme } from './hooks/useTheme';
import { useUndoHistory, Snapshot } from './hooks/useUndoHistory';
import { expandEvents } from './recurrenceUtils';
import { cn } from './utils/cn';
import { reminderFireTime } from './reminderUtils';
import { scheduleReminderNotifications } from './utils/pwa';
import { updateWidget, onWidgetAction } from './utils/widget';
import { applyNativeReminderSound, isNativePlatform, NATIVE_SOUND_CHANGED } from './utils/nativeNotifications';
import {
  loadSportCache,
  loadSportSettings,
  saveSportCache,
  saveSportSettings,
  selectionKey,
  sportCalendarEvents,
  SportCache,
  SportSettings,
  SPORT_CATEGORY,
  SPORT_CATEGORY_ID,
  SPORT_REFRESH_MS,
  SPORT_RETRY_MS,
  mergeSportEvents,
  dartPlayerNames,
} from './sport/sportStore';
import { fetchSportEvents } from './sport/fetchSport';
import { SportSettingsPanel } from './components/SportSettingsPanel';

import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { MonthView } from './components/MonthView';
import { WeekView } from './components/WeekView';
import { DayView } from './components/DayView';
import { AgendaView } from './components/AgendaView';
import { YearView } from './components/YearView';
import { EventModal } from './components/EventModal';
import { EventPopover } from './components/EventPopover';
import { EmptyState } from './components/EmptyState';
import { ReminderToast } from './components/ReminderToast';
import { UpdatePrompt } from './components/UpdatePrompt';
import { CategoryManager } from './components/CategoryManager';

function App() {
  const [currentDate, setCurrentDate] = useState(new Date());
  // Siedem kolumn na telefonie zostawia na tytuł kilka znaków, więc tam zaczynamy od dnia.
  // Na starcie wracamy do ostatnio używanego widoku.
  const [view, setView] = useState<ViewMode>(
    () => loadView() ?? (window.innerWidth < 640 ? 'day' : 'week')
  );
  // Po instalacji kalendarz jest pusty. Przykłady demonstracyjne z dawnych wersji
  // (mylone z prawdziwymi planami) oraz zdublowane identyfikatory sprząta cleanLoadedEvents.
  const [events, setEvents] = useState<CalendarEvent[]>(() => cleanLoadedEvents(loadEvents() ?? []));
  const [categories, setCategories] = useState<Category[]>(() =>
    hydrateCategories(dedupeCategories(loadCategories() ?? DEFAULT_CATEGORIES))
  );
  // Święta mają własną kategorię tylko do wyświetlania — włącza się je w ustawieniach świąt.
  const [visibleCategories, setVisibleCategories] = useState<Set<string>>(
    () => new Set([...categories.map((c) => c.id), HOLIDAY_CATEGORY_ID, SPORT_CATEGORY_ID])
  );
  const [holidaySettings, setHolidaySettings] = useState<HolidaySettings>(() => loadHolidaySettings());
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>(() => loadSettings());
  const [theme, setTheme] = useTheme();

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [modalInitial, setModalInitial] = useState<Partial<CalendarEvent> | undefined>();

  // Popover state
  const [popoverEvent, setPopoverEvent] = useState<CalendarEvent | null>(null);
  const [popoverPos, setPopoverPos] = useState({ x: 0, y: 0 });

  // Na wąskim ekranie panel boczny nachodzi na kalendarz, więc startuje zamknięty.
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 1024);

  // Aktywne przypomnienia widoczne na ekranie
  const [activeReminders, setActiveReminders] = useState<CalendarEvent[]>([]);
  // Zmienia się, gdy na telefonie powstał nowy kanał z własnym dźwiękiem — wtedy przeplanowujemy.
  const [soundChannelVersion, setSoundChannelVersion] = useState(0);
  useEffect(() => {
    const onChange = () => setSoundChannelVersion((v) => v + 1);
    window.addEventListener(NATIVE_SOUND_CHANGED, onChange);
    return () => window.removeEventListener(NATIVE_SOUND_CHANGED, onChange);
  }, []);

  /**
   * Serie rozwijamy na konkretne wystąpienia. Zakres pokrywa i to, co widać na ekranie,
   * i najbliższe tygodnie, żeby przypomnienia miały o czym przypominać.
   */
  const expandedEvents = useMemo(() => {
    const now = new Date();
    // Widok roku potrzebuje wystąpień z całego roku, pozostałe — okolicy bieżącej daty.
    const viewStart =
      view === 'year' ? new Date(currentDate.getFullYear(), 0, 1) : startOfDay(subDays(currentDate, 45));
    const viewEnd =
      view === 'year'
        ? endOfDay(new Date(currentDate.getFullYear(), 11, 31))
        : endOfDay(addDays(currentDate, 45));
    const rangeStart = viewStart < subDays(now, 1) ? viewStart : startOfDay(subDays(now, 1));
    const rangeEnd = viewEnd > addDays(now, 60) ? viewEnd : endOfDay(addDays(now, 60));
    return expandEvents(events, rangeStart, rangeEnd);
  }, [events, currentDate, view]);

  /** Święta z lat wokół oglądanej daty i bieżącego roku (widżet, przełom roku). */
  const holidays = useMemo(() => {
    const y = currentDate.getFullYear();
    const now = new Date().getFullYear();
    return holidayEvents([y - 1, y, y + 1, now, now + 1], holidaySettings);
  }, [currentDate, holidaySettings]);

  /**
   * Terminarze sportowe z sieci. Pobieramy je tylko, gdy użytkownik wybrał jakąś dyscyplinę,
   * najwyżej co 12 godzin; między pobraniami działają z zapisanej kopii (także offline).
   */
  const [sportSettings, setSportSettings] = useState<SportSettings>(() => loadSportSettings());
  const [sportCache, setSportCache] = useState<SportCache | null>(() => loadSportCache());
  const [sportLoading, setSportLoading] = useState(false);
  const [sportError, setSportError] = useState<string | null>(null);
  useEffect(() => saveSportSettings(sportSettings), [sportSettings]);

  const refreshSport = useCallback(async (selected: SportSettings['selected']) => {
    if (selected.length === 0) return;
    setSportLoading(true);
    setSportError(null);
    try {
      const { events: fresh, errors, failed } = await fetchSportEvents(selected);
      const previous = loadSportCache();
      const list = mergeSportEvents(fresh, previous?.events, failed);
      if (list.length === 0 && errors.length > 0) throw new Error(errors[0]);
      const cache: SportCache = { key: selectionKey(selected), fetchedAt: Date.now(), events: list, errors };
      setSportCache(cache);
      saveSportCache(cache);
      if (errors.length > 0) setSportError('Część terminarzy nie dała się pobrać — spróbuję ponownie później.');
    } catch {
      setSportError('Nie udało się pobrać terminarza. Sprawdź połączenie z internetem.');
    } finally {
      setSportLoading(false);
    }
  }, []);

  useEffect(() => {
    const { selected } = sportSettings;
    if (selected.length === 0) return;
    const maxAge = sportCache?.errors.length ? SPORT_RETRY_MS : SPORT_REFRESH_MS;
    const stale =
      !sportCache || sportCache.key !== selectionKey(selected) || Date.now() - sportCache.fetchedAt > maxAge;
    if (stale) void refreshSport(selected);
    // sportCache celowo poza zależnościami — liczy się tylko zmiana wyboru.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sportSettings.selected, refreshSport]);

  const sportEvents = useMemo(
    () => (sportCache && sportSettings.selected.length > 0 ? sportCalendarEvents(sportCache.events, sportSettings) : []),
    [sportCache, sportSettings]
  );

  const dartSuggestions = useMemo(() => dartPlayerNames(sportCache?.events ?? []), [sportCache]);

  /** Własne wydarzenia i sport — z nich powstają przypomnienia. */
  const reminderEvents = useMemo(() => [...expandedEvents, ...sportEvents], [expandedEvents, sportEvents]);

  /** To, co rysują widoki: wydarzenia użytkownika, święta i sport. */
  const displayEvents = useMemo(
    () => [...holidays, ...expandedEvents, ...sportEvents],
    [holidays, expandedEvents, sportEvents]
  );
  const displayCategories = useMemo(() => [...categories, HOLIDAY_CATEGORY, SPORT_CATEGORY], [categories]);

  const eventsRef = useRef(events);
  eventsRef.current = events;

  const applySnapshot = useCallback((snapshot: Partial<Snapshot>) => {
    if (snapshot.events) setEvents(snapshot.events);
    if (snapshot.categories) setCategories(snapshot.categories);
  }, []);

  const { commit, undo, canUndo, undoLabel } = useUndoHistory({ events, categories }, applySnapshot);

  /** Skrót do najczęstszego przypadku: zmiana samych wydarzeń, liczona z bieżącego stanu. */
  const commitEvents = useCallback(
    (label: string, updater: (prev: CalendarEvent[]) => CalendarEvent[]) => {
      commit(label, { events: updater(eventsRef.current) });
    },
    [commit]
  );

  useEffect(() => saveEvents(events), [events]);
  useEffect(() => saveCategories(dehydrateCategories(categories)), [categories]);

  // Nowo dodana kategoria ma być od razu widoczna w kalendarzu.
  useEffect(() => {
    setVisibleCategories((prev) => {
      const missing = categories.filter((c) => !prev.has(c.id));
      if (missing.length === 0) return prev;
      const next = new Set(prev);
      missing.forEach((c) => next.add(c.id));
      return next;
    });
  }, [categories]);
  useEffect(() => saveSettings(reminderSettings), [reminderSettings]);
  useEffect(() => saveHolidaySettings(holidaySettings), [holidaySettings]);
  useEffect(() => unlockAudioOnFirstGesture(), []);
  useEffect(() => saveView(view), [view]);
  // Przygotowujemy własny dźwięk, żeby przypomnienie mogło zagrać od razu.
  useEffect(() => {
    void loadCustomSound();
  }, []);

  /**
   * Na telefonie przypomnienie przy zamkniętej aplikacji to powiadomienie systemowe — bez niego
   * nic nie zadzwoni. Wcześniej trzeba je było włączyć ręcznie w panelu i łatwo było to przeoczyć,
   * więc przy pierwszym uruchomieniu prosimy o zgodę i włączamy je. Robimy to raz, żeby użytkownik
   * mógł je potem świadomie wyłączyć.
   */
  useEffect(() => {
    if (!isNativePlatform() || wasNotificationSetupDone()) return;
    void (async () => {
      let permission = await getNotificationPermission();
      if (permission === 'default') permission = await requestNotificationPermission();
      markNotificationSetupDone();
      if (permission === 'granted') {
        setReminderSettings((s) => (s.systemNotifications ? s : { ...s, systemNotifications: true }));
      }
    })();
  }, []);

  // Dzwonek i powiadomienia czytają ustawienia w chwili zadziałania, nie z domknięcia sprzed godziny.
  const settingsRef = useRef(reminderSettings);
  settingsRef.current = reminderSettings;

  const handleReminderFire = useCallback((event: CalendarEvent) => {
    setActiveReminders((prev) => (prev.some((e) => e.id === event.id) ? prev : [...prev, event]));

    const settings = settingsRef.current;
    if (settings.soundEnabled) playReminderSound(settings.sound, settings.volume);
    if (settings.systemNotifications) {
      const when = event.allDay ? 'Całodniowe' : format(event.start, 'HH:mm');
      showSystemNotification(event.title, `${when} · ${event.description || 'Zbliża się wydarzenie'}`);
    }
  }, []);

  const { snooze, clearFired } = useReminders(reminderEvents, handleReminderFire);

  /**
   * Przekazujemy nadchodzące przypomnienia Service Workerowi. Tam, gdzie przeglądarka
   * to wspiera, pokaże je nawet przy zamkniętej aplikacji.
   */
  useEffect(() => {
    if (!reminderSettings.systemNotifications) return;

    const now = Date.now();
    const horizon = now + 30 * 24 * 60 * 60 * 1000;
    const items = reminderEvents
      .map((event) => ({ event, fireAt: reminderFireTime(event) }))
      .filter((x): x is { event: CalendarEvent; fireAt: Date } => x.fireAt !== null)
      .map(({ event, fireAt }) => ({
        id: event.id,
        title: event.title,
        body: `${event.allDay ? 'Całodniowe' : format(event.start, 'HH:mm')} · ${
          event.description || 'Zbliża się wydarzenie'
        }`,
        timestamp: fireAt.getTime(),
      }))
      .filter((item) => item.timestamp > now && item.timestamp < horizon)
      .sort((a, b) => a.timestamp - b.timestamp)
      .slice(0, 50);

    // Na telefonie dźwięk przypomnienia przy zamkniętej aplikacji zależy od kanału powiadomień.
    const wlasny = reminderSettings.soundEnabled && reminderSettings.sound === 'custom';
    void applyNativeReminderSound(wlasny).then(() => scheduleReminderNotifications(items));
  }, [
    reminderEvents,
    reminderSettings.systemNotifications,
    reminderSettings.sound,
    reminderSettings.soundEnabled,
    soundChannelVersion,
  ]);

  const dismissReminder = useCallback((eventId: string) => {
    // Własny utwór gra do 20 s — po „OK” albo „Odłóż” ma ucichnąć od razu.
    stopCustomSound();
    setActiveReminders((prev) => prev.filter((e) => e.id !== eventId));
  }, []);

  const snoozeReminder = useCallback(
    (eventId: string) => {
      snooze(eventId, 5);
      dismissReminder(eventId);
    },
    [snooze, dismissReminder]
  );

  const toggleCategory = useCallback((id: string) => {
    setVisibleCategories((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // Event handlers
  const handleEventClick = useCallback((event: CalendarEvent, position: { x: number; y: number }) => {
    setPopoverEvent(event);
    setPopoverPos(position);
  }, []);

  const handleCreateFromDrag = useCallback((start: Date, end: Date) => {
    setEditingEvent(null);
    setModalInitial({ start, end, categoryId: 'work' });
    setModalOpen(true);
  }, []);

  const handleDayClick = useCallback((day: Date) => {
    const start = new Date(day);
    start.setHours(9, 0, 0, 0);
    const end = new Date(day);
    end.setHours(10, 0, 0, 0);
    setEditingEvent(null);
    setModalInitial({ start, end, categoryId: 'work' });
    setModalOpen(true);
  }, []);

  const handleCreateButton = useCallback(() => {
    setEditingEvent(null);
    setModalInitial(undefined);
    setModalOpen(true);
  }, []);

  // Widżet na ekranie głównym dostaje aktualne wydarzenia po każdej zmianie.
  useEffect(() => {
    void updateWidget([...events, ...holidays, ...sportEvents], displayCategories);
  }, [events, holidays, sportEvents, displayCategories]);

  // Kliknięcia w widżecie: „+” otwiera nowe wydarzenie, wiersz — jego dzień.
  useEffect(
    () =>
      onWidgetAction(({ akcja, dzien }) => {
        setPopoverEvent(null);
        if (akcja === 'nowe') {
          setCurrentDate(new Date());
          handleCreateButton();
        } else if (akcja === 'dzien' && dzien) {
          setModalOpen(false);
          setCurrentDate(parseDayInput(dzien));
          setView('day');
        } else {
          setModalOpen(false);
          setCurrentDate(new Date());
        }
      }),
    [handleCreateButton]
  );

  /** Wystąpienie serii wskazuje na wydarzenie źródłowe — to jego edytujemy. */
  const resolveMaster = useCallback(
    (event: CalendarEvent): CalendarEvent =>
      event.seriesId ? events.find((e) => e.id === event.seriesId) ?? event : event,
    [events]
  );

  const openEventForEditing = useCallback(
    (event: CalendarEvent) => {
      const master = resolveMaster(event);
      setEditingEvent(master);
      setModalInitial(master);
      setModalOpen(true);
      setPopoverEvent(null);
    },
    [resolveMaster]
  );

  const handleSaveEvent = useCallback(
    (eventData: Omit<CalendarEvent, 'id'>) => {
      if (editingEvent) {
        // Rozpisujemy na istniejący wpis, żeby nie zgubić listy usuniętych wystąpień.
        commitEvents('Zmianę wydarzenia', (prev) =>
          prev.map((e) => (e.id === editingEvent.id ? { ...e, ...eventData } : e))
        );
        // Zmieniona godzina lub przypomnienie ma zadziałać ponownie.
        clearFired(editingEvent.id);
        dismissReminder(editingEvent.id);
      } else {
        const newEvent: CalendarEvent = { ...eventData, id: generateId() };
        commitEvents('Dodanie wydarzenia', (prev) => [...prev, newEvent]);
      }
      setModalOpen(false);
      setEditingEvent(null);
    },
    [editingEvent, clearFired, dismissReminder, commitEvents]
  );

  /**
   * Zapisuje wydarzenie przesunięte lub rozciągnięte myszą.
   * Przy serii przesuwamy wydarzenie źródłowe o tę samą różnicę, więc zmiana obejmuje wszystkie powtórzenia.
   */
  const handleEventChange = useCallback(
    (event: CalendarEvent, start: Date, end: Date) => {
      // Święta są wyliczane — nie da się ich przesunąć.
      if (event.holiday || event.external) return;
      const masterId = event.seriesId ?? event.id;
      const deltaStart = start.getTime() - event.start.getTime();
      const deltaEnd = end.getTime() - event.end.getTime();
      if (deltaStart === 0 && deltaEnd === 0) return;

      commitEvents('Przesunięcie wydarzenia', (prev) =>
        prev.map((e) =>
          e.id === masterId
            ? {
                ...e,
                start: new Date(e.start.getTime() + deltaStart),
                end: new Date(e.end.getTime() + deltaEnd),
              }
            : e
        )
      );
      clearFired(event.id);
      dismissReminder(event.id);
    },
    [clearFired, dismissReminder, commitEvents]
  );

  const handleDeleteEvent = useCallback(
    (id: string) => {
      commitEvents('Usunięcie wydarzenia', (prev) => prev.filter((e) => e.id !== id));
      setModalOpen(false);
      setEditingEvent(null);
      setPopoverEvent(null);
      dismissReminder(id);
    },
    [dismissReminder, commitEvents]
  );

  /** Usuwa pojedyncze wystąpienie serii, zostawiając resztę powtórzeń. */
  const deleteOccurrence = useCallback(
    (event: CalendarEvent) => {
      if (!event.seriesId || !event.occurrenceDate) {
        handleDeleteEvent(event.id);
        return;
      }
      const { seriesId, occurrenceDate } = event;
      commitEvents('Usunięcie wystąpienia', (prev) =>
        prev.map((e) =>
          e.id === seriesId ? { ...e, exceptions: [...(e.exceptions ?? []), occurrenceDate] } : e
        )
      );
      setPopoverEvent(null);
      dismissReminder(event.id);
    },
    [handleDeleteEvent, dismissReminder, commitEvents]
  );

  const deleteSeries = useCallback(
    (event: CalendarEvent) => {
      const masterId = event.seriesId ?? event.id;
      commitEvents('Usunięcie serii', (prev) => prev.filter((e) => e.id !== masterId));
      setPopoverEvent(null);
      dismissReminder(event.id);
    },
    [dismissReminder, commitEvents]
  );

  const handleEditFromPopover = useCallback(() => {
    if (!popoverEvent) return;
    openEventForEditing(popoverEvent);
  }, [popoverEvent, openEventForEditing]);

  const handleSaveCategories = useCallback(
    (next: Category[]) => {
      const fallback = next[0]?.id;
      const alive = new Set(next.map((c) => c.id));
      // Wydarzenia po usuniętej kategorii muszą gdzieś trafić, inaczej zniknęłyby z widoku.
      const movedEvents = fallback
        ? eventsRef.current.map((e) => (alive.has(e.categoryId) ? e : { ...e, categoryId: fallback }))
        : eventsRef.current;

      commit('Zmianę kategorii', { categories: next, events: movedEvents });
    },
    [commit]
  );

  const countEventsInCategory = useCallback(
    (categoryId: string) => events.filter((e) => e.categoryId === categoryId).length,
    [events]
  );

  const handleImport = useCallback(
    (imported: CalendarEvent[]) => {
      commitEvents('Import wydarzeń', (prev) => [...prev, ...imported]);
    },
    [commitEvents]
  );


  const summaryRange = useMemo(() => getViewRange(currentDate, view), [currentDate, view]);
  const summaryLabel = useMemo(
    () =>
      view === 'day'
        ? format(summaryRange.start, 'EEEE, d MMMM yyyy')
        : `${format(summaryRange.start, 'd MMM')} – ${format(summaryRange.end, 'd MMM yyyy')}`,
    [summaryRange, view]
  );

  // Rośnie przy naciśnięciu „/", żeby wyszukiwarka przejęła kursor.
  const [searchFocusSignal, setSearchFocusSignal] = useState(0);

  const handleSearchSelect = useCallback((event: CalendarEvent) => {
    setCurrentDate(event.start);
    setView('day');
  }, []);

  const shortcutHandlers = useMemo(
    () => ({
      onView: setView,
      onPrev: () => setCurrentDate((d) => shiftByView(d, view, -1)),
      onNext: () => setCurrentDate((d) => shiftByView(d, view, 1)),
      onToday: () => setCurrentDate(new Date()),
      onCreate: handleCreateButton,
      onSearch: () => setSearchFocusSignal((n) => n + 1),
      onUndo: undo,
    }),
    [view, handleCreateButton, undo]
  );

  // Przy otwartym oknie edycji skróty tylko przeszkadzałyby. W aplikacji na telefonie wyłączone
  // całkiem: klawiatura ekranowa potrafi dosłać litery po zamknięciu pola tekstowego, a „n”
  // otwierało wtedy puste okno nowego wydarzenia.
  useKeyboardShortcuts(shortcutHandlers, !modalOpen && !isNativePlatform());

  const popoverCategory = useMemo(
    () => (popoverEvent ? displayCategories.find((c) => c.id === popoverEvent.categoryId) : null),
    [popoverEvent, displayCategories]
  );

  return (
    <div className="app-shell flex flex-col bg-white dark:bg-gray-900 overflow-hidden">
      {/* Header */}
      <Header
        currentDate={currentDate}
        setCurrentDate={setCurrentDate}
        view={view}
        setView={setView}
        events={events}
        categories={categories}
        onSearchSelect={handleSearchSelect}
        searchFocusSignal={searchFocusSignal}
        canUndo={canUndo}
        undoLabel={undoLabel}
        onUndo={undo}
      />

      {/* relative — panel boczny pozycjonuje się względem obszaru treści */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Sidebar toggle for mobile */}
        {/* Przy otwartym panelu chowamy przycisk, bo leżał na jego zawartości. */}
        <button
          data-print-hide
          onClick={() => setSidebarOpen(true)}
          aria-label="Pokaż panel boczny"
          className={cn(
            'fixed bottom-[calc(1rem+var(--sa-bottom))] left-[calc(1rem+var(--sa-left))] z-40 lg:hidden w-12 h-12 bg-blue-500 text-white rounded-full shadow-lg items-center justify-center hover:bg-blue-600 transition-colors',
            sidebarOpen ? 'hidden' : 'flex'
          )}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        {/* Sidebar */}
        <div data-print-hide className={cn('sidebar-panel', sidebarOpen && 'is-open')}>
          <Sidebar
            currentDate={currentDate}
            setCurrentDate={setCurrentDate}
            categories={categories}
            visibleCategories={visibleCategories}
            toggleCategory={toggleCategory}
            onCreateEvent={() => {
              // Na telefonie panel przykrywałby nowe wydarzenie po zapisaniu.
              if (window.innerWidth < 1024) setSidebarOpen(false);
              handleCreateButton();
            }}
            onClose={() => setSidebarOpen(false)}
            onManageCategories={() => setCategoryManagerOpen(true)}
            reminderSettings={reminderSettings}
            onReminderSettingsChange={setReminderSettings}
            events={events}
            theme={theme}
            onThemeChange={setTheme}
            onImport={handleImport}
            makeId={generateId}
            summaryEvents={expandedEvents.filter((e) => visibleCategories.has(e.categoryId))}
            summaryRange={summaryRange}
            summaryLabel={summaryLabel}
            holidaySettings={holidaySettings}
            onHolidaySettingsChange={setHolidaySettings}
            sportPanel={
              <SportSettingsPanel
                settings={sportSettings}
                onChange={setSportSettings}
                loading={sportLoading}
                fetchedAt={sportCache?.key === selectionKey(sportSettings.selected) ? sportCache.fetchedAt : null}
                count={sportEvents.length}
                error={sportError}
                onRefresh={() => void refreshSport(sportSettings.selected)}
                dartSuggestions={dartSuggestions}
              />
            }
          />
        </div>

        {/* Backdrop for mobile sidebar */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/20 z-20 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Main calendar view */}
        <main className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-gray-900 relative">
          {events.length === 0 && sportEvents.length === 0 && (
            <EmptyState onCreate={handleCreateButton} />
          )}
          {view === 'year' && (
            <YearView
              currentDate={currentDate}
              events={reminderEvents}
              holidays={holidays}
              visibleCategories={visibleCategories}
              onOpenDay={(day) => {
                setCurrentDate(day);
                setView('day');
              }}
              onOpenMonth={(month) => {
                setCurrentDate(month);
                setView('month');
              }}
            />
          )}
          {view === 'month' && (
            <MonthView
              currentDate={currentDate}
              events={displayEvents}
              categories={displayCategories}
              visibleCategories={visibleCategories}
              onEventClick={handleEventClick}
              onDayClick={handleDayClick}
              setView={setView}
              setCurrentDate={setCurrentDate}
            />
          )}
          {view === 'week' && (
            <WeekView
              currentDate={currentDate}
              events={displayEvents}
              categories={displayCategories}
              visibleCategories={visibleCategories}
              onEventClick={handleEventClick}
              onCreateEvent={handleCreateFromDrag}
              onEventChange={handleEventChange}
            />
          )}
          {view === 'day' && (
            <DayView
              currentDate={currentDate}
              events={displayEvents}
              categories={displayCategories}
              visibleCategories={visibleCategories}
              onEventClick={handleEventClick}
              onCreateEvent={handleCreateFromDrag}
              onEventChange={handleEventChange}
            />
          )}
          {view === 'agenda' && (
            <AgendaView
              currentDate={currentDate}
              events={displayEvents}
              categories={displayCategories}
              visibleCategories={visibleCategories}
              onEventClick={handleEventClick}
            />
          )}
        </main>
      </div>

      {/* Event Modal */}
      <EventModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingEvent(null);
        }}
        onSave={handleSaveEvent}
        onDelete={editingEvent ? () => handleDeleteEvent(editingEvent.id) : undefined}
        categories={categories}
        initialData={modalInitial}
        editing={!!editingEvent}
        defaultReminderMinutes={reminderSettings.defaultMinutes}
      />

      {/* Event Popover */}
      {popoverEvent && popoverCategory && (
        <EventPopover
          event={popoverEvent}
          category={popoverCategory}
          position={popoverPos}
          onClose={() => setPopoverEvent(null)}
          onEdit={popoverEvent.holiday || popoverEvent.external ? undefined : handleEditFromPopover}
          onDelete={popoverEvent.holiday || popoverEvent.external ? undefined : () => deleteOccurrence(popoverEvent)}
          onDeleteSeries={popoverEvent.seriesId ? () => deleteSeries(popoverEvent) : undefined}
        />
      )}

      {/* Kategorie */}
      <CategoryManager
        isOpen={categoryManagerOpen}
        onClose={() => setCategoryManagerOpen(false)}
        categories={categories}
        onSave={handleSaveCategories}
        usageCount={countEventsInCategory}
        makeId={generateId}
      />

      {/* Przypomnienia */}
      <UpdatePrompt />

      <ReminderToast
        reminders={activeReminders}
        categories={categories}
        onDismiss={dismissReminder}
        onSnooze={snoozeReminder}
        onOpen={openEventForEditing}
      />
    </div>
  );
}

export default App;
