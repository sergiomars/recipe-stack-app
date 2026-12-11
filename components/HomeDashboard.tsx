import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import type { createSupabaseServerClient } from "@/lib/supabase-server";
import { relationArray } from "@/lib/relations";
import { DASHBOARD_TIME_ZONE, dashboardMealSlots, dashboardWeek, makeShoppingOverview, sortDashboardMeals, type DashboardMealSlot } from "@/lib/home-dashboard";
import type { ShoppingCategory } from "@/lib/shopping-categories";
import styles from "./HomeDashboard.module.css";

type Recipe = { id: string; title: string };
const DASHBOARD_LIST_LIMIT = 5;
type DashboardMeal = { id: string; plan_date: string; meal_type: DashboardMealSlot; recipe: { title: string } | { title: string }[] | null; recipe_id: string };
type ShoppingCategoryRow = { ingredient_key: string; category: ShoppingCategory };
const mealDateFormat = new Intl.DateTimeFormat("de-CH", { timeZone: DASHBOARD_TIME_ZONE, weekday: "short", day: "numeric", month: "short" });
const heroDateFormat = new Intl.DateTimeFormat("de-CH", { timeZone: DASHBOARD_TIME_ZONE, weekday: "long", day: "numeric", month: "long" });
const eventDateFormat = new Intl.DateTimeFormat("de-CH", { timeZone: DASHBOARD_TIME_ZONE, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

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

function CardHeading({ id, title, subtitle, icon }: { id: string; title: string; subtitle: string; icon: DashboardIcon }) {
  return <header className={styles.cardHeading}>
    <span className={styles.icon}><Icon name={icon} /></span>
    <div><h2 id={id}>{title}</h2><p>{subtitle}</p></div>
  </header>;
}

export default async function HomeDashboard({
  supabase, user,
}: { supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>; user: User }) {
  const now = new Date();
  const { today, tomorrow, end } = dashboardWeek(now);
  const [calendar, stack, shopping, catalog, overrides, event, lists] = await Promise.all([
    supabase.from("calendar_meals").select("id,plan_date,meal_type,recipe_id,recipe:recipes!inner(title)")
      .eq("user_id", user.id).gte("plan_date", today).lt("plan_date", end).order("plan_date"),
    supabase.from("recipe_stack").select("recipe:recipes!inner(id,title)", { count: "exact" })
      .eq("user_id", user.id).order("position").order("id").limit(8),
    supabase.from("shopping_items").select("name,checked", { count: "exact" }).eq("user_id", user.id).limit(1000),
    supabase.from("shopping_ingredient_categories").select("ingredient_key,category"),
    supabase.from("shopping_ingredient_category_overrides").select("ingredient_key,category").eq("user_id", user.id),
    supabase.from("calendar_events").select("title,starts_at").eq("user_id", user.id)
      .gte("starts_at", now.toISOString()).order("starts_at").limit(1).maybeSingle(),
    supabase.from("custom_lists").select("id,name").eq("user_id", user.id)
      .order("created_at", { ascending: false }).order("id").limit(DASHBOARD_LIST_LIMIT),
  ]);

  const meals = sortDashboardMeals(((calendar.data ?? []) as unknown as DashboardMeal[]).flatMap(row => {
    const recipe = relationArray(row.recipe)[0];
    return recipe ? [{ ...row, recipe }] : [];
  }));
  const stackRecipes = (stack.data ?? []).flatMap(row => relationArray(row.recipe)) as Recipe[];
  const stackCount = stack.count ?? stackRecipes.length;
  const inCalendar = new Set(meals.map(meal => meal.recipe_id));
  const savedMenus = stackRecipes.filter(recipe => !inCalendar.has(recipe.id)).slice(0, 3);
  const items = shopping.data ?? [];
  const truncated = shopping.count !== null && shopping.count > items.length;
  const exactOpen = truncated ? await supabase.from("shopping_items")
    .select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("checked", false) : null;
  const categoriesAvailable = !truncated && !catalog.error && !overrides.error;
  const toCategoryMap = (rows: ShoppingCategoryRow[]) => Object.fromEntries(rows.map(row => [row.ingredient_key, row.category]));
  const shoppingOverview = makeShoppingOverview(items,
    toCategoryMap((catalog.data ?? []) as ShoppingCategoryRow[]),
    toCategoryMap((overrides.data ?? []) as ShoppingCategoryRow[]),
  );
  const total = shopping.count ?? shoppingOverview.total;
  const open = truncated ? exactOpen?.count ?? null : shoppingOverview.open;
  const done = open === null ? null : Math.max(0, total - open);
  const firstName = typeof user.user_metadata?.first_name === "string" ? user.user_metadata.first_name.trim() : "";
  const nextEvent = event.data;
  const recentLists = lists.data ?? [];
  function dayLabel(date: string) {
    if (date === today) return "Heute";
    if (date === tomorrow) return "Morgen";
    return mealDateFormat.format(new Date(date + "T12:00:00Z"));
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
        <CardHeading id="dashboard-menu-title" title="Geplante Menüs" subtitle="Heute und die nächsten 6 Tage" icon="calendar" />
        {calendar.error ? <p className={styles.empty}>Kalendermenüs konnten gerade nicht geladen werden.</p>
          : meals.length ? <>
            <ul className={styles.meals}>{meals.slice(0, 5).map(meal =>
              <li key={meal.id}>
                <time className={styles.mealDay} dateTime={meal.plan_date}>{dayLabel(meal.plan_date)}</time>
                <div><span className={styles.mealSlot}>{dashboardMealSlots[meal.meal_type]}</span>
                  <Link href={`/recipes/${meal.recipe_id}`}>{meal.recipe.title}</Link></div>
              </li>
            )}</ul>
            {meals.length > 5 && <p className={styles.note}>{meals.length - 5} weitere im Kalender</p>}
          </> : <p className={styles.empty}>Für die nächsten 7 Tage ist noch kein Menü im Kalender eingetragen.</p>}
        {savedMenus.length > 0 && <div className={styles.savedMenus}><h3>In deinen Menüs gespeichert</h3><ul>{savedMenus.map(recipe =>
          <li key={recipe.id}><Link href={`/recipes/${recipe.id}`}>{recipe.title}</Link></li>
        )}</ul></div>}
        <footer className={styles.cardFooter}>
          <Link className={styles.textLink} href="/calendar">Zum Kalender <span aria-hidden="true">→</span></Link>
          <Link className={styles.textLink} href="/stack">
            {stack.error || !stackCount ? "Deine Menüs" : `Alle Menüs (${stackCount})`} <span aria-hidden="true">→</span>
          </Link>
        </footer>
      </section>

      <section className={styles.card} aria-labelledby="dashboard-shopping-title">
        <CardHeading id="dashboard-shopping-title" title="Einkauf" subtitle="Was noch auf deiner Liste steht" icon="basket" />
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
      </section>

      <section className={styles.card} aria-labelledby="dashboard-lists-title">
        <CardHeading id="dashboard-lists-title" title="Deine Listen" subtitle="Zuletzt erstellt" icon="lists" />
        {lists.error ? <p className={styles.empty}>Die Listen konnten gerade nicht geladen werden.</p>
          : recentLists.length ? <ul className={styles.listLinks}>{recentLists.map(list =>
            <li key={list.id}><Link href={`/lists/${list.id}`} prefetch={false}>
              <span>{list.name}</span><span aria-hidden="true">→</span>
            </Link></li>
          )}</ul> : <p className={styles.empty}>Du hast noch keine Listen.</p>}
        <footer className={styles.cardFooter}>
          <Link className={styles.textLink} href="/lists">{!lists.error && !recentLists.length ? "Liste erstellen" : "Alle Listen"} <span aria-hidden="true">→</span></Link>
        </footer>
      </section>

      <section className={styles.card} aria-labelledby="dashboard-calendar-title">
        <CardHeading id="dashboard-calendar-title" title="Kalender" subtitle="Deine anstehenden Termine" icon="clock" />
        {event.error ? <p className={styles.empty}>Termine konnten gerade nicht geladen werden.</p>
          : nextEvent ? <div className={styles.appointment}>
            <div><span>Nächster Termin</span><h3>{nextEvent.title}</h3></div>
            <time dateTime={nextEvent.starts_at}>{eventDateFormat.format(new Date(nextEvent.starts_at))}</time>
          </div> : <p className={styles.empty}>Keine anstehenden Termine.</p>}
        <footer className={styles.cardFooter}>
          <Link className={styles.textLink} href="/calendar">Kalender öffnen <span aria-hidden="true">→</span></Link>
        </footer>
      </section>
    </div>
  </main>;
}
