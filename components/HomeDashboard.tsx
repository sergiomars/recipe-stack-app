import { Suspense } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import type { createSupabaseServerClient } from "@/lib/supabase-server";
import { relationArray } from "@/lib/relations";
import { calendarDurationLabel } from "@/lib/calendar-format";
import { DASHBOARD_AGENDA_LIMIT, DASHBOARD_TIME_ZONE, dashboardAgendaPreview, dashboardDateKey, dashboardMealSlots, dashboardDates, dashboardMenuRows, makeShoppingOverview, sortDashboardMeals, type DashboardMealSlot } from "@/lib/home-dashboard";
import type { ShoppingCategory } from "@/lib/shopping-categories";
import { recipePhotoUrl } from "@/lib/recipe-photo";
import styles from "./HomeDashboard.module.css";

type Recipe = { id: string; title: string };
const DASHBOARD_LIST_LIMIT = 5;
const DASHBOARD_MENU_LIMIT = 8;
const MENU_CALENDAR_LOOKAHEAD_LIMIT = 90;
type DashboardMeal = { id: string; plan_date: string; meal_type: DashboardMealSlot; recipe: { title: string } | { title: string }[] | null; recipe_id: string };
type ShoppingCategoryRow = { ingredient_key: string; category: ShoppingCategory };
const mealDateFormat = new Intl.DateTimeFormat("de-CH", { timeZone: DASHBOARD_TIME_ZONE, weekday: "short", day: "numeric", month: "short" });
const shortMealDateFormat = new Intl.DateTimeFormat("de-CH", { timeZone: DASHBOARD_TIME_ZONE, day: "numeric", month: "short" });
const fullMealDateFormat = new Intl.DateTimeFormat("de-CH", { timeZone: DASHBOARD_TIME_ZONE, weekday: "short", day: "numeric", month: "short", year: "numeric" });
const heroDateFormat = new Intl.DateTimeFormat("de-CH", { timeZone: DASHBOARD_TIME_ZONE, weekday: "long", day: "numeric", month: "long" });
const eventTimeFormat = new Intl.DateTimeFormat("de-CH", { timeZone: DASHBOARD_TIME_ZONE, hour: "2-digit", minute: "2-digit" });

type DashboardIcon = "calendar" | "basket" | "book" | "lists" | "clock";

function Icon({ name }: { name: DashboardIcon }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "calendar" && <><rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M8 3.5v4m8-4v4M4 10h16M8 14h3m2 3h3"/></>}
    {name === "basket" && <><path d="M4 8h16l-1.4 10H5.4L4 8Zm4 0 4-5 4 5M9 12v3m6-3v3"/></>}
    {name === "book" && <><path d="M5 4.75h10.5A3.5 3.5 0 0 1 19 8.25v11H8.5A3.5 3.5 0 0 1 5 15.75v-11Z"/><path d="M5 15.5A3.5 3.5 0 0 1 8.5 12H19M9 8h6"/></>}
    {name === "lists" && <><rect x="5" y="4" width="14" height="16" rx="2"/><path d="M11 9h4m-4 3h4m-4 3h4M8.5 9h.01m-.01 3h.01m-.01 3h.01"/></>}
    {name === "clock" && <><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5l3 1.7"/></>}
  </svg>;
}

function CardHeading({ id, title, subtitle, icon }: { id: string; title: string; subtitle?: string; icon: DashboardIcon }) {
  return <header className={styles.cardHeading}>
    <span className={styles.icon}><Icon name={icon} /></span>
    <div><h2 id={id}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
  </header>;
}

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type DashboardQueries = ReturnType<typeof startDashboardQueries>;
type DayLabel = (date: string) => string;

type DashboardTiming = { ms: number; failed: boolean };
type RecordDashboardTiming = (key: string, timing: DashboardTiming) => void;

function startDashboardQueries(supabase: Supabase, userId: string, today: string, now: Date, record?: RecordDashboardTiming) {
  function start<T extends { error: unknown }>(key: string, query: PromiseLike<T>) {
    if (!record) return Promise.resolve(query);
    const startedAt = performance.now();
    return Promise.resolve(query).then(result => {
      record(key, { ms: Math.round(performance.now() - startedAt), failed: Boolean(result.error) });
      return result;
    }, error => {
      record(key, { ms: Math.round(performance.now() - startedAt), failed: true });
      throw error;
    });
  }
  // Start each request once. The cards await only the data they need.
  return {
    calendar: start("calendar", supabase.from("calendar_meals").select("id,plan_date,meal_type,recipe_id,recipe:recipes!inner(title)")
      .eq("user_id", userId).gte("plan_date", today).order("plan_date").order("meal_type").limit(MENU_CALENDAR_LOOKAHEAD_LIMIT)),
    stack: start("stack", supabase.from("recipe_stack").select("recipe:recipes!inner(id,title)", { count: "exact" })
      .eq("user_id", userId).order("position").order("id").limit(DASHBOARD_MENU_LIMIT)),
    shopping: start("shopping", supabase.from("shopping_items").select("name,checked", { count: "exact" }).eq("user_id", userId).limit(1000)),
    catalog: start("catalog", supabase.from("shopping_ingredient_categories").select("ingredient_key,category")),
    overrides: start("overrides", supabase.from("shopping_ingredient_category_overrides").select("ingredient_key,category").eq("user_id", userId)),
    events: start("events", supabase.from("calendar_events").select("id,title,starts_at,duration_minutes").eq("user_id", userId)
      .gte("starts_at", now.toISOString()).order("starts_at").order("id").limit(DASHBOARD_AGENDA_LIMIT)),
    lists: start("lists", supabase.from("custom_lists").select("id,name").eq("user_id", userId)
      .order("created_at", { ascending: false }).order("id").limit(DASHBOARD_LIST_LIMIT)),
  };
}

function mealAssignments(rows: unknown) {
  return ((rows ?? []) as DashboardMeal[]).flatMap(row => {
    const recipe = relationArray(row.recipe)[0];
    return recipe ? [{ ...row, recipe }] : [];
  });
}

function CardLoading() {
  return <p className={styles.empty} role="status">Wird geladen …</p>;
}

function MenuPhotoPlaceholder() {
  return <span className={styles.mealPhoto} aria-hidden="true"><Icon name="book" /></span>;
}

async function MenuPhoto({ id, photos }: { id: string; photos: Promise<Map<string, string>> }) {
  const revision = (await photos).get(id);
  return revision
    ? <img className={styles.mealPhoto} src={recipePhotoUrl(id, revision, "icon")} width={24} height={24} alt="" loading="lazy" decoding="async" />
    : <MenuPhotoPlaceholder />;
}

async function MenuDetails({ queries, dayLabel, supabase }: { queries: DashboardQueries; dayLabel: DayLabel; supabase: Supabase }) {
  const [calendar, stack] = await Promise.all([queries.calendar, queries.stack]);
  const assignments = mealAssignments(calendar.data);
  const stackRecipes = (stack.data ?? []).flatMap(row => relationArray(row.recipe)) as Recipe[];
  const stackCount = stack.count ?? stackRecipes.length;
  const menus = dashboardMenuRows(assignments, stackRecipes, DASHBOARD_MENU_LIMIT);
  // Only ask for metadata for displayed rows; render names and placeholders without waiting.
  const photos = menus.length
    ? Promise.resolve(supabase.from("recipe_photos").select("recipe_id,revision")
      .in("recipe_id", menus.map(menu => menu.id)).abortSignal(AbortSignal.timeout(2500)))
      .then(({ data }) => new Map<string, string>((data ?? []).map(row => [row.recipe_id, row.revision])))
      .catch(() => new Map<string, string>())
    : Promise.resolve(new Map<string, string>());

  return <>
    {menus.length > 0 && <ul className={styles.meals}>{menus.map(menu =>
      <li key={menu.id}>
        <Link href={`/recipes/${menu.id}`}>
          <Suspense fallback={<MenuPhotoPlaceholder />}><MenuPhoto id={menu.id} photos={photos} /></Suspense>
          <span>{menu.title}</span>
        </Link>
        {menu.scheduled && <span className={styles.mealSchedule}>
          <time dateTime={menu.scheduled.plan_date}>{dayLabel(menu.scheduled.plan_date)}</time>
          <span aria-hidden="true"> · </span>{dashboardMealSlots[menu.scheduled.meal_type]}
        </span>}
      </li>
    )}</ul>}
    {calendar.error && stack.error && <p className={styles.empty}>Menüs konnten gerade nicht geladen werden.</p>}
    <footer className={styles.cardFooter}>
      <Link className={styles.textLink} href="/stack">
        {stack.error || !stackCount ? "Deine Menüs" : `Alle Menüs (${stackCount})`} <span aria-hidden="true">→</span>
      </Link>
    </footer>
  </>;
}

async function ShoppingDetails({ queries, supabase, userId }: { queries: DashboardQueries; supabase: Supabase; userId: string }) {
  const [shopping, catalog, overrides] = await Promise.all([queries.shopping, queries.catalog, queries.overrides]);
  const items = shopping.data ?? [];
  const truncated = shopping.count !== null && shopping.count > items.length;
  const exactOpen = truncated ? await supabase.from("shopping_items")
    .select("id", { count: "exact", head: true }).eq("user_id", userId).eq("checked", false) : null;
  const categoriesAvailable = !truncated && !catalog.error && !overrides.error;
  const toCategoryMap = (rows: ShoppingCategoryRow[]) => Object.fromEntries(rows.map(row => [row.ingredient_key, row.category]));
  const shoppingOverview = makeShoppingOverview(items,
    toCategoryMap((catalog.data ?? []) as ShoppingCategoryRow[]),
    toCategoryMap((overrides.data ?? []) as ShoppingCategoryRow[]),
  );
  const total = shopping.count ?? shoppingOverview.total;
  const open = truncated ? exactOpen?.count ?? null : shoppingOverview.open;
  const done = open === null ? null : Math.max(0, total - open);

  return <>
    {shopping.error || open === null || done === null
      ? <p className={styles.empty}>Die Einkaufsliste konnte gerade nicht geladen werden.</p>
      : !total ? <p className={styles.empty}>Deine Einkaufsliste ist noch leer.</p>
      : <>
        <div className={styles.shoppingStats}>
          <div className={styles.openCount}><strong>{open}</strong><span>Artikel offen</span></div>
          <span className={styles.doneCount}>{done} von {total} erledigt</span>
        </div>
        <progress className={styles.progress} max={total} value={done} aria-label="Erledigte Einkäufe" />
        {!open ? <p className={styles.empty}>Alles erledigt.</p> : categoriesAvailable
          ? <ul className={styles.categories} aria-label="Offene Artikel pro Kategorie">{shoppingOverview.groups.map(group =>
            <li key={group.id} data-category={group.id}><span>{group.id === "other" ? "Sonstige" : group.label}</span><strong>{group.count}</strong></li>
          )}</ul>
          : <p className={styles.note}>Die Kategorien findest du in der Einkaufsliste.</p>}
      </>}
    <footer className={styles.cardFooter}><Link className={styles.textLink} href="/shopping">Zur Einkaufsliste <span aria-hidden="true">→</span></Link></footer>
  </>;
}

async function ListDetails({ queries }: { queries: DashboardQueries }) {
  const lists = await queries.lists;
  const recentLists = lists.data ?? [];

  return <>
    {lists.error ? <p className={styles.empty}>Die Listen konnten gerade nicht geladen werden.</p>
      : recentLists.length ? <ul className={styles.listLinks}>{recentLists.map(list =>
        <li key={list.id}><Link href={`/lists/${list.id}`} prefetch={false}>
          <span>{list.name}</span><span aria-hidden="true">→</span>
        </Link></li>
      )}</ul> : <p className={styles.empty}>Du hast noch keine Listen.</p>}
    <footer className={styles.cardFooter}>
      <Link className={styles.textLink} href="/lists">{!lists.error && !recentLists.length ? "Liste erstellen" : "Alle Listen"} <span aria-hidden="true">→</span></Link>
    </footer>
  </>;
}

async function CalendarDetails({ queries, dayLabel }: { queries: DashboardQueries; dayLabel: DayLabel }) {
  const [events, calendar] = await Promise.all([queries.events, queries.calendar]);
  const agenda = dashboardAgendaPreview(events.data ?? [], sortDashboardMeals(mealAssignments(calendar.data)));

  return <>
    <section className={styles.agendaSection} aria-labelledby="dashboard-calendar-events-title">
      <h3 id="dashboard-calendar-events-title">Nächste Termine</h3>
      {events.error ? <p className={styles.empty}>Termine konnten gerade nicht geladen werden.</p>
        : agenda.events.length ? <ul className={styles.agendaRows}>{agenda.events.map(event => {
          const startsAt = new Date(event.starts_at);
          return <li key={event.id}>
            <time dateTime={event.starts_at}>{dayLabel(dashboardDateKey(startsAt))}<small>{eventTimeFormat.format(startsAt)}</small></time>
            <div><strong>{event.title}</strong><small>{calendarDurationLabel(event.duration_minutes)}</small></div>
          </li>;
        })}</ul> : <p className={styles.empty}>Keine anstehenden Termine.</p>}
    </section>
    <section className={styles.agendaSection} aria-labelledby="dashboard-calendar-meals-title">
      <h3 id="dashboard-calendar-meals-title">Geplante Menüs</h3>
      {calendar.error ? <p className={styles.empty}>Kalendermenüs konnten gerade nicht geladen werden.</p>
        : agenda.meals.length ? <ul className={styles.agendaRows}>{agenda.meals.map(meal =>
          <li key={meal.id}>
            <time dateTime={meal.plan_date}>{dayLabel(meal.plan_date)}<small>{dashboardMealSlots[meal.meal_type]}</small></time>
            <Link href={`/recipes/${meal.recipe_id}`} prefetch={false}>{meal.recipe.title}</Link>
          </li>
        )}</ul> : <p className={styles.empty}>Keine Menüs im Kalender geplant.</p>}
    </section>
    <footer className={styles.cardFooter}>
      <Link className={styles.textLink} href="/calendar?view=upcoming">Alle Termine & Menüs <span aria-hidden="true">→</span></Link>
    </footer>
  </>;
}

const timingLabels: Record<keyof DashboardQueries, string> = {
  calendar: "Kalendermenüs", stack: "Menüs", shopping: "Einkaufsartikel",
  catalog: "Standardkategorien", overrides: "Eigene Kategorien", events: "Termine", lists: "Listen",
};

async function DashboardTimings({ loginMs, timings, queries }: {
  loginMs: number;
  timings: Map<string, DashboardTiming>;
  queries: DashboardQueries;
}) {
  await Promise.allSettled(Object.values(queries));
  return <section className={styles.card} aria-labelledby="dashboard-performance-title">
    <h2 id="dashboard-performance-title">Performance-Messung (Preview)</h2>
    <p>Serverseitige Zeiten in Millisekunden. Die Dashboard-Abfragen laufen parallel. Bilder, Browser-Rendering und die vorgeschaltete Sitzungsprüfung sind nicht enthalten.</p>
    <dl>
      <div><dt>Login-Prüfung (getUser)</dt><dd>{loginMs} ms</dd></div>
      {Object.entries(timingLabels).map(([key, label]) => {
        const timing = timings.get(key);
        return <div key={key}><dt>{label}</dt>
          <dd>{timing ? `${timing.ms} ms${timing.failed ? " (fehlgeschlagen)" : ""}` : "Nicht gemessen"}</dd>
        </div>;
      })}
    </dl>
  </section>;
}

export default function HomeDashboard({ supabase, user, loginMs }: { supabase: Supabase; user: User; loginMs: number | null }) {
  const now = new Date();
  const { today, tomorrow } = dashboardDates(now);
  const timings = loginMs === null ? null : new Map<string, DashboardTiming>();
  const record: RecordDashboardTiming | undefined = timings ? (key, timing) => { timings.set(key, timing); } : undefined;
  const queries = startDashboardQueries(supabase, user.id, today, now, record);
  const firstName = typeof user.user_metadata?.first_name === "string" ? user.user_metadata.first_name.trim() : "";
  function dayLabel(date: string) {
    const day = new Date(date + "T12:00:00Z");
    if (date === today || date === tomorrow) return `${date === today ? "Heute" : "Morgen"}, ${shortMealDateFormat.format(day)}`;
    return (date.slice(0, 4) === today.slice(0, 4) ? mealDateFormat : fullMealDateFormat).format(day);
  }

  return <main className={styles.dashboard}>
    <header className={styles.intro}>
      <div className={styles.introContent}>
        <time className={styles.kicker} dateTime={today}>{heroDateFormat.format(now)}</time>
        <h1>{firstName ? `Hallo, ${firstName}!` : "Willkommen daheim!"}</h1>
        <p>Menüs, Einkauf, Listen und Kalender auf einen Blick.</p>
      </div>
      <Link className={styles.heroLink} href="/recipes"><Icon name="book" /> Rezepte entdecken <span aria-hidden="true">↗</span></Link>
    </header>

    <div className={styles.contentGrid}>
      <section className={styles.card} aria-labelledby="dashboard-menu-title">
        <CardHeading id="dashboard-menu-title" title="Geplante Menüs" icon="calendar" />
        <Suspense fallback={<CardLoading />}>
          <MenuDetails queries={queries} dayLabel={dayLabel} supabase={supabase} />
        </Suspense>
      </section>

      <section className={styles.card} aria-labelledby="dashboard-shopping-title">
        <CardHeading id="dashboard-shopping-title" title="Einkauf" subtitle="Was noch auf deiner Liste steht" icon="basket" />
        <Suspense fallback={<CardLoading />}>
          <ShoppingDetails queries={queries} supabase={supabase} userId={user.id} />
        </Suspense>
      </section>

      <section className={styles.card} aria-labelledby="dashboard-lists-title">
        <CardHeading id="dashboard-lists-title" title="Deine Listen" subtitle="Zuletzt erstellt" icon="lists" />
        <Suspense fallback={<CardLoading />}>
          <ListDetails queries={queries} />
        </Suspense>
      </section>

      <section className={styles.card} aria-labelledby="dashboard-calendar-title">
        <CardHeading id="dashboard-calendar-title" title="Kalender" subtitle="Nächste Termine & Menüs" icon="clock" />
        <Suspense fallback={<CardLoading />}>
          <CalendarDetails queries={queries} dayLabel={dayLabel} />
        </Suspense>
      </section>
    </div>
    {loginMs !== null && timings && <Suspense fallback={null}>
      <DashboardTimings loginMs={loginMs} timings={timings} queries={queries} />
    </Suspense>}
  </main>;
}
