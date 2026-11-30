"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import AuthGate from "@/components/AuthGate";
import { createClient } from "@/lib/supabase";
import { relationArray } from "@/lib/relations";
import { compareAlphabetically } from "@/lib/alphabetical";
import { showToast } from "@/lib/toast";

type Recipe = { id: string; title: string };
type MealType = "morning" | "lunch" | "evening";
type CalendarMeal = { id: string; plan_date: string; meal_type: MealType; recipe_id: string; recipeTitle: string };
type CalendarEvent = { id: string; title: string; starts_at: string; duration_minutes: number };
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
function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} Min.`;
  return rest ? `${hours} Std. ${rest} Min.` : `${hours} Std.`;
}
function weekLabel(start: Date, end: Date) {
  const format = new Intl.DateTimeFormat("de-CH", { day: "numeric", month: "short" });
  return `${format.format(start)} – ${format.format(end)}`;
}

export default function CalendarPage() {
  const supabase = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [meals, setMeals] = useState<CalendarMeal[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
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
      supabase.from("calendar_meals").select("id,plan_date,meal_type,recipe_id,recipe:recipes(title)").gte("plan_date", weekStartKey).lt("plan_date", weekEndKey),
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

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, [supabase]);
  useEffect(() => { if (userId) void loadWeek(); }, [loadWeek, userId]);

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
      <div><span className="eyebrow"><span className="eyebrow-dot"/> DEINE WOCHE</span><h1>Kalender</h1><p className="muted">Ordne Menüs morgens, mittags oder abends zu. Tippe auf eine Uhrzeit, um einen Termin einzutragen.</p></div>
      <div className="calendar-week-navigation"><button className="icon-button" onClick={() => setWeekStart(current => addDays(current, -7))} aria-label="Vorherige Woche" title="Vorherige Woche">‹</button><strong>{weekLabel(weekStart, addDays(weekEnd, -1))}</strong><button className="icon-button" onClick={() => setWeekStart(current => addDays(current, 7))} aria-label="Nächste Woche" title="Nächste Woche">›</button><button className="btn secondary" onClick={() => setWeekStart(startOfWeek(new Date()))}>Heute</button></div>
    </header>

    <section className="calendar-week-scroll" aria-label="Wochenkalender">
      <div className="calendar-week-grid">{weekDays.map(day => {
        const key = dateKey(day);
        const dayMeals = meals.filter(meal => meal.plan_date === key);
        const dayEvents = events.filter(event => dateKey(new Date(event.starts_at)) === key);
        return <article key={key} className={`calendar-day${key === todayKey ? " is-today" : ""}`}>
          <header className="calendar-day-header"><span>{new Intl.DateTimeFormat("de-CH", { weekday: "long" }).format(day)}</span><strong>{new Intl.DateTimeFormat("de-CH", { day: "numeric", month: "short" }).format(day)}</strong></header>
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
            {hours.map(hour => <div className="calendar-hour-row" key={hour}>
              <button type="button" className="calendar-time-slot" onClick={() => openEventDialog(key, hour)} aria-label={`Termin am ${key} um ${String(hour).padStart(2, "0")}:00 eintragen`}>
                <time>{String(hour).padStart(2, "0")}:00</time><span aria-hidden="true">+</span>
              </button>
              <div className="calendar-hour-events">{dayEvents.filter(event => new Date(event.starts_at).getHours() === hour).map(event => <div className="calendar-event-chip" key={event.id}>
                <strong className="calendar-event-title">{event.title}</strong>
                <span>{new Date(event.starts_at).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" })} · {durationLabel(event.duration_minutes)}</span>
                <button className="icon-button" onClick={() => deleteEvent(event.id)} aria-label={`${event.title} löschen`} title="Eintrag löschen">×</button>
              </div>)}</div>
            </div>)}
            {dayEvents.some(event => new Date(event.starts_at).getHours() < 6 || new Date(event.starts_at).getHours() > 22) && <div className="calendar-outside-hours"><span className="calendar-slot-label">Ausserhalb der Tagesansicht</span>{dayEvents.filter(event => new Date(event.starts_at).getHours() < 6 || new Date(event.starts_at).getHours() > 22).map(event => <div className="calendar-event-chip" key={event.id}><strong className="calendar-event-title">{event.title}</strong><span>{new Date(event.starts_at).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" })} · {durationLabel(event.duration_minutes)}</span><button className="icon-button" onClick={() => deleteEvent(event.id)} aria-label={`${event.title} löschen`}>×</button></div>)}</div>}
          </div>
        </article>;
      })}</div>
    </section>
    {!recipes.length && <p className="calendar-footnote">Füge zuerst Rezepte zu <Link href="/stack">deinen Menüs</Link> hinzu, um sie im Kalender einzuplanen.</p>}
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
