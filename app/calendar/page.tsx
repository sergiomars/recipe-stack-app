"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { calendarDurationLabel } from "@/lib/calendar-format";
import { FormEvent, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import AuthGate from "@/components/AuthGate";
import { createClient } from "@/lib/supabase";
import { relationArray } from "@/lib/relations";
import { compareAlphabetically } from "@/lib/alphabetical";
import { showToast } from "@/lib/toast";

type Recipe = { id: string; title: string };
type MealType = "morning" | "lunch" | "evening";
type CalendarMeal = { id: string; plan_date: string; meal_type: MealType; recipe_id: string; recipeTitle: string };
type CalendarEvent = { id: string; title: string; starts_at: string; duration_minutes: number };
type CalendarView = "calendar" | "upcoming";
const mealTypes: { id: MealType; label: string }[] = [
  { id: "morning", label: "Morgens" },
  { id: "lunch", label: "Mittags" },
  { id: "evening", label: "Abends" },
];

function startOfWeek(date: Date) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day;
}
function addDays(date: Date, count: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + count);
  return result;
}
function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function toLocalDateTimeValue(date: Date) {
  return `${dateKey(date)}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
function layoutTimedEvents(events: CalendarEvent[]) {
  const laneEnds: number[] = [];
  return [...events].sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()).map(event => {
    const start = new Date(event.starts_at);
    const startMinute = start.getHours() * 60 + start.getMinutes();
    let lane = laneEnds.findIndex(end => end <= startMinute);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = startMinute + event.duration_minutes;
    return { event, startMinute, lane };
  }).map(item => ({ ...item, laneCount: Math.max(laneEnds.length, 1) }));
}
function weekLabel(start: Date, end: Date) {
  const format = new Intl.DateTimeFormat("de-CH", { day: "numeric", month: "short" });
  return `${format.format(start)} – ${format.format(end)}`;
}

export default function CalendarPage() {
  return <Suspense fallback={<main className="container"><h1>Kalender</h1></main>}><CalendarContent /></Suspense>;
}

function CalendarContent() {
  const supabase = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [meals, setMeals] = useState<CalendarMeal[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const params = useSearchParams();
  const view: CalendarView = params.get("view") === "upcoming" ? "upcoming" : "calendar";

  function setView(nextView: CalendarView) {
    if (nextView === view) return;
    const url = new URL(window.location.href);
    if (nextView === "upcoming") url.searchParams.set("view", "upcoming");
    else url.searchParams.delete("view");
    window.history.replaceState(null, "", url);
  }

  const [upcomingEvents, setUpcomingEvents] = useState<CalendarEvent[]>([]);
  const [upcomingMeals, setUpcomingMeals] = useState<CalendarMeal[]>([]);
  const [eventDialogOpen, setEventDialogOpen] = useState(false);
  const [eventTitle, setEventTitle] = useState("");
  const [eventDateTime, setEventDateTime] = useState(() => toLocalDateTimeValue(new Date()));
  const [eventDuration, setEventDuration] = useState("60");
  const [busy, setBusy] = useState(false);

  const weekEnd = addDays(weekStart, 7);
  const weekStartKey = dateKey(weekStart);
  const weekEndKey = dateKey(weekEnd);
  const rangeStart = new Date(weekStartKey + "T00:00:00");
  const rangeEnd = new Date(weekEndKey + "T00:00:00");

  const loadWeek = useCallback(async () => {
    if (!userId) return;
    const [{ data: mealRows, error: mealError }, { data: eventRows, error: eventError }, { data: stackRows, error: stackError }] = await Promise.all([
      supabase.from("calendar_meals").select("id,plan_date,meal_type,recipe_id,recipe:recipes!inner(title)").gte("plan_date", weekStartKey).lt("plan_date", weekEndKey),
      supabase.from("calendar_events").select("id,title,starts_at,duration_minutes").gte("starts_at", rangeStart.toISOString()).lt("starts_at", rangeEnd.toISOString()).order("starts_at"),
      supabase.from("recipe_stack").select("recipe_id"),
    ]);
    const error = mealError ?? eventError ?? stackError;
    if (error) { showToast(`Kalender konnte nicht geladen werden: ${error.message}`, "error"); return; }
    const normalizedMeals = (mealRows ?? []).map(row => ({ ...row, recipeTitle: relationArray(row.recipe).map(recipe => recipe.title).join("") })) as CalendarMeal[];
    setMeals(normalizedMeals);
    setEvents((eventRows ?? []) as CalendarEvent[]);
    const recipeIds = [...new Set((stackRows ?? []).map(row => row.recipe_id))];
    if (!recipeIds.length) { setRecipes([]); return; }
    const { data: menuRecipes, error: recipeError } = await supabase.from("recipes").select("id,title").in("id", recipeIds);
    if (recipeError) { showToast(`Menüs konnten nicht geladen werden: ${recipeError.message}`, "error"); return; }
    setRecipes([...(menuRecipes ?? [])].sort((a,b)=>compareAlphabetically(a.title,b.title)));
  }, [supabase, userId, weekStartKey, weekEndKey]);

  const loadUpcoming = useCallback(async () => {
    if (!userId) return;
    const fromNow = new Date();
    const [{ data: eventRows, error: eventError }, { data: mealRows, error: mealError }] = await Promise.all([
      supabase.from("calendar_events").select("id,title,starts_at,duration_minutes").gte("starts_at", fromNow.toISOString()).order("starts_at").limit(50),
      supabase.from("calendar_meals").select("id,plan_date,meal_type,recipe_id,recipe:recipes!inner(title)").gte("plan_date", dateKey(new Date())).order("plan_date").limit(50),
    ]);
    const error = eventError ?? mealError;
    if (error) { showToast(`Nächste Termine konnten nicht geladen werden: ${error.message}`, "error"); return; }
    setUpcomingEvents((eventRows ?? []) as CalendarEvent[]);
    setUpcomingMeals((mealRows ?? []).map(row => ({ ...row, recipeTitle: relationArray(row.recipe).map(recipe => recipe.title).join("") })) as CalendarMeal[]);
  }, [supabase, userId]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, [supabase]);
  useEffect(() => { if (userId) void loadWeek(); }, [loadWeek, userId]);
  useEffect(() => { if (userId && view === "upcoming") void loadUpcoming(); }, [loadUpcoming, userId, view]);

  useEffect(() => {
    if (!eventDialogOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setEventDialogOpen(false);
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [eventDialogOpen]);

  function openEventDialog(day: string, hour: number) {
    setEventDateTime(`${day}T${String(hour).padStart(2, "0")}:00`);
    setEventTitle("");
    setEventDialogOpen(true);
  }

  async function addEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!eventTitle.trim() || !eventDateTime || busy) return;
    setBusy(true);
    const { error } = await supabase.from("calendar_events").insert({
      title: eventTitle.trim(),
      starts_at: new Date(eventDateTime).toISOString(),
      duration_minutes: Number(eventDuration),
    });
    if (error) showToast(`Eintrag konnte nicht erstellt werden: ${error.message}`, "error");
    else { setEventTitle(""); setEventDialogOpen(false); showToast("Kalendereintrag erstellt."); await loadWeek(); }
    setBusy(false);
  }

  async function assignMeal(planDate: string, mealType: MealType, recipeId: string) {
    setBusy(true);
    const result = recipeId
      ? await supabase.from("calendar_meals").upsert({ plan_date: planDate, meal_type: mealType, recipe_id: recipeId }, { onConflict: "user_id,plan_date,meal_type" })
      : await supabase.from("calendar_meals").delete().eq("plan_date", planDate).eq("meal_type", mealType);
    if (result.error) showToast(`Menü konnte nicht aktualisiert werden: ${result.error.message}`, "error");
    else { showToast(recipeId ? "Menü zugewiesen." : "Menü entfernt.", "info"); await loadWeek(); }
    setBusy(false);
  }

  async function deleteEvent(eventId: string) {
    const { error } = await supabase.from("calendar_events").delete().eq("id", eventId);
    if (error) showToast(`Eintrag konnte nicht gelöscht werden: ${error.message}`, "error");
    else { setEvents(current => current.filter(event => event.id !== eventId)); showToast("Kalendereintrag gelöscht.", "info"); }
  }

  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const hours = Array.from({ length: 17 }, (_, index) => index + 6);
  const todayKey = dateKey(new Date());

  return <AuthGate><main className="container calendar-page">
    <header className="calendar-header">
      <div><span className="eyebrow"><span className="eyebrow-dot"/> DEINE WOCHE</span><h1>{view === "calendar" ? "Kalender" : "Nächste Termine & Menüs"}</h1><p className="muted">{view === "calendar" ? "Ordne Menüs morgens, mittags oder abends zu. Tippe auf eine Uhrzeit, um einen Termin einzutragen." : "Deine anstehenden Termine und geplanten Mahlzeiten auf einen Blick."}</p></div>
      {view === "calendar" && <div className="calendar-week-navigation"><button className="icon-button" onClick={() => setWeekStart(current => addDays(current, -7))} aria-label="Vorherige Woche" title="Vorherige Woche">‹</button><strong>{weekLabel(weekStart, addDays(weekEnd, -1))}</strong><button className="icon-button" onClick={() => setWeekStart(current => addDays(current, 7))} aria-label="Nächste Woche" title="Nächste Woche">›</button><button className="btn secondary" onClick={() => setWeekStart(startOfWeek(new Date()))}>Heute</button></div>}
    </header>

    <div className="calendar-view-toggle" role="tablist" aria-label="Kalenderansicht">
      <button role="tab" aria-selected={view === "calendar"} className={view === "calendar" ? "is-active" : ""} onClick={() => setView("calendar")}>Kalender</button>
      <button role="tab" aria-selected={view === "upcoming"} className={view === "upcoming" ? "is-active" : ""} onClick={() => setView("upcoming")}>Nächste Termine & Menüs</button>
    </div>

    {view === "calendar" ? <>
    <section className="calendar-week-scroll" aria-label="Wochenkalender">
      <div className="calendar-week-grid">{weekDays.map(day => {
        const key = dateKey(day);
        const dayMeals = meals.filter(meal => meal.plan_date === key);
        const dayEvents = events.filter(event => dateKey(new Date(event.starts_at)) === key);
        const timedEvents = layoutTimedEvents(dayEvents.filter(event => new Date(event.starts_at).getHours() >= 6 && new Date(event.starts_at).getHours() <= 22));
        return <article key={key} className={`calendar-day${key === todayKey ? " is-today" : ""}`}>
          <header className={`calendar-day-header${key === todayKey ? " is-today-header" : ""}`}><span className="calendar-day-weekday">{new Intl.DateTimeFormat("de-CH", { weekday: "long" }).format(day)}</span><strong>{new Intl.DateTimeFormat("de-CH", { day: "numeric", month: "short" }).format(day)}</strong>{key === todayKey && <span className="calendar-today-badge">HEUTE</span>}</header>
          <div className="calendar-meal-slots">{mealTypes.map(mealType => {
            const meal = dayMeals.find(item => item.meal_type === mealType.id);
            const selectedIsInMenus = meal && !recipes.some(recipe => recipe.id === meal.recipe_id);
            return <div className={`calendar-meal-slot${meal ? " is-assigned" : ""}`} key={mealType.id}>
              <div className="calendar-meal-slot-header"><span className="calendar-slot-label">{mealType.label}</span>{meal && <button className="calendar-meal-remove" onClick={() => assignMeal(key, mealType.id, "")} disabled={busy} aria-label={`${meal.recipeTitle} entfernen`}>×</button>}</div>
              {meal && <Link className="calendar-assigned-meal" href={`/recipes/${meal.recipe_id}`}>{meal.recipeTitle}</Link>}
              <select aria-label={`${mealType.label} am ${key}`} value={meal?.recipe_id ?? ""} onChange={event => assignMeal(key, mealType.id, event.target.value)} disabled={busy || (!recipes.length && !meal)}>
                <option value="">{recipes.length ? meal ? "Menü ändern…" : "+ Menü zuweisen…" : "Menüs zuerst planen"}</option>
                {selectedIsInMenus && <option value={meal.recipe_id}>{meal.recipeTitle} (nicht mehr in Menüs)</option>}
                {recipes.map(recipe => <option key={recipe.id} value={recipe.id}>{recipe.title}</option>)}
              </select>
            </div>;
          })}</div>
          <div className="calendar-timeline" aria-label={`Termine am ${key}`}>
            {hours.map(hour => <button type="button" className="calendar-time-slot" key={hour} onClick={() => openEventDialog(key, hour)} aria-label={`Termin am ${key} um ${String(hour).padStart(2, "0")}:00 eintragen`}>
              <time>{String(hour).padStart(2, "0")}:00</time><span aria-hidden="true">+</span>
            </button>)}
            <div className="calendar-events-overlay">{timedEvents.map(({ event, startMinute, lane, laneCount }) => {
              const visibleMinutes = Math.min(event.duration_minutes, 23 * 60 - startMinute);
              const laneWidth = 100 / laneCount;
              const style = { top: `${((startMinute - 360) / 60) * 42}px`, height: `${Math.max(28, (visibleMinutes / 60) * 42 - 3)}px`, left: `calc(${lane * laneWidth}% + 3px)`, width: `calc(${laneWidth}% - 6px)` };
              return <div className="calendar-event-block" style={style} key={event.id}>
                <strong className="calendar-event-title">{event.title}</strong>
                <span>{new Date(event.starts_at).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" })} · {calendarDurationLabel(event.duration_minutes)}</span>
                <button className="icon-button" onClick={() => deleteEvent(event.id)} aria-label={`${event.title} löschen`} title="Eintrag löschen">×</button>
              </div>;
            })}</div>
            {dayEvents.some(event => new Date(event.starts_at).getHours() < 6 || new Date(event.starts_at).getHours() > 22) && <div className="calendar-outside-hours"><span className="calendar-slot-label">Ausserhalb der Tagesansicht</span>{dayEvents.filter(event => new Date(event.starts_at).getHours() < 6 || new Date(event.starts_at).getHours() > 22).map(event => <div className="calendar-event-chip" key={event.id}><strong className="calendar-event-title">{event.title}</strong><span>{new Date(event.starts_at).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" })} · {calendarDurationLabel(event.duration_minutes)}</span><button className="icon-button" onClick={() => deleteEvent(event.id)} aria-label={`${event.title} löschen`}>×</button></div>)}</div>}
          </div>
        </article>;
      })}</div>
    </section>
    {!recipes.length && <p className="calendar-footnote">Füge zuerst Rezepte zu <Link href="/stack">deinen Menüs</Link> hinzu, um sie im Kalender einzuplanen.</p>}
    </> : <section className="upcoming-calendar-grid">
      <article className="card upcoming-calendar-card"><div className="upcoming-calendar-heading"><span className="calendar-upcoming-icon" aria-hidden="true">◷</span><div><h2>Nächste Termine</h2><p className="muted">Deine anstehenden Einträge</p></div></div>
        {upcomingEvents.length ? <ul className="list upcoming-calendar-list">{upcomingEvents.map(event => <li key={event.id}><time><strong>{new Intl.DateTimeFormat("de-CH", { weekday: "short", day: "numeric", month: "short" }).format(new Date(event.starts_at))}</strong><span>{new Date(event.starts_at).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" })}</span></time><div><strong>{event.title}</strong><small>{calendarDurationLabel(event.duration_minutes)}</small></div></li>)}</ul> : <div className="admin-empty"><strong>Keine Termine geplant</strong><span>Tippe im Kalender auf eine Uhrzeit, um einen Eintrag anzulegen.</span></div>}
      </article>
      <article className="card upcoming-calendar-card"><div className="upcoming-calendar-heading"><span className="calendar-upcoming-icon" aria-hidden="true">✦</span><div><h2>Geplante Menüs</h2><p className="muted">Deine nächsten Mahlzeiten</p></div></div>
        {upcomingMeals.length ? <ul className="list upcoming-calendar-list">{upcomingMeals.map(meal => <li key={meal.id}><time><strong>{new Intl.DateTimeFormat("de-CH", { weekday: "short", day: "numeric", month: "short" }).format(new Date(`${meal.plan_date}T12:00:00`))}</strong><span>{mealTypes.find(type => type.id === meal.meal_type)?.label}</span></time><div><strong>{meal.recipeTitle}</strong><small>{mealTypes.find(type => type.id === meal.meal_type)?.label}</small></div></li>)}</ul> : <div className="admin-empty"><strong>Keine Menüs geplant</strong><span>Plane Mahlzeiten im Kalender oder füge Rezepte zu deinen Menüs hinzu.</span></div>}
      </article>
    </section>}
    {eventDialogOpen && <div className="calendar-dialog-overlay" onMouseDown={event => { if (event.target === event.currentTarget) setEventDialogOpen(false); }}>
      <section className="calendar-event-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-event-dialog-title">
        <div className="calendar-dialog-heading"><div><span className="eyebrow">KALENDEREINTRAG</span><h2 id="calendar-event-dialog-title">Termin eintragen</h2></div><button className="icon-button" type="button" onClick={() => setEventDialogOpen(false)} aria-label="Schliessen">×</button></div>
        <form className="calendar-dialog-form" onSubmit={addEvent}>
          <label><span>Titel</span><input autoFocus required maxLength={120} placeholder="Was steht an?" value={eventTitle} onChange={event => setEventTitle(event.target.value)} /></label>
          <label><span>Datum und Uhrzeit</span><input type="datetime-local" required value={eventDateTime} onChange={event => setEventDateTime(event.target.value)} /></label>
          <label><span>Dauer in Minuten</span><input type="number" min="1" max="1440" required value={eventDuration} onChange={event => setEventDuration(event.target.value)} /></label>
          <div className="calendar-dialog-actions"><button className="btn secondary" type="button" onClick={() => setEventDialogOpen(false)}>Abbrechen</button><button className="btn" disabled={busy}>{busy ? "Speichere…" : "Eintrag speichern"}</button></div>
        </form>
      </section>
    </div>}
  </main></AuthGate>;
}
