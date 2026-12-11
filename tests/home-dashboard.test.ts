import assert from "node:assert/strict";
import { test } from "node:test";
import { dashboardAgendaPreview, dashboardDates, dashboardMenuRows, makeShoppingOverview, sortDashboardMeals } from "../lib/home-dashboard";

test("dashboard uses the Swiss date even around midnight and daylight saving", () => {
  assert.deepEqual(dashboardDates(new Date("2026-03-28T23:30:00Z")), {
    today: "2026-03-29", tomorrow: "2026-03-30",
  });
  assert.equal(dashboardDates(new Date("2026-12-31T23:30:00Z")).today, "2027-01-01");
});

test("sorts scheduled meals by date and then breakfast, lunch, dinner", () => {
  const rows = [
    { plan_date: "2026-12-11", meal_type: "evening" },
    { plan_date: "2026-12-12", meal_type: "morning" },
    { plan_date: "2026-12-11", meal_type: "lunch" },
  ] as const;
  assert.deepEqual(sortDashboardMeals([...rows]), [rows[2], rows[0], rows[1]]);
});

test("counts only open items per category and prefers the user's override", () => {
  const stats = makeShoppingOverview([
    { name: " Avocado ", checked: false },
    { name: "Avocado", checked: true },
    { name: "  Hafer   Milch  ", checked: false },
    { name: "Tee", checked: false },
  ], { avocado: "produce", "hafer milch": "dairy" }, { "hafer milch": "other" });
  assert.deepEqual(stats.groups.map(({ id, count }) => [id, count]), [["produce", 1], ["other", 2]]);
  assert.deepEqual([stats.total, stats.open, stats.done], [4, 3, 1]);
  assert.deepEqual(makeShoppingOverview([], {}, {}), { total: 0, open: 0, done: 0, groups: [] });
});

test("renders one row per recipe, shows its earliest upcoming date and keeps unscheduled names", () => {
  const upcoming = [
    { recipe_id: "a", recipe: { title: "Rösti" }, plan_date: "2026-12-20", meal_type: "morning" },
    { recipe_id: "b", recipe: { title: "Suppe" }, plan_date: "2026-12-11", meal_type: "lunch" },
    { recipe_id: "b", recipe: { title: "Suppe" }, plan_date: "2026-12-11", meal_type: "morning" },
  ] as const;
  const rows = dashboardMenuRows([...upcoming], [{ id: "a", title: "Rösti" }, { id: "c", title: "Lasagne" }], 8);
  assert.deepEqual(rows, [
    { id: "b", title: "Suppe", scheduled: { plan_date: "2026-12-11", meal_type: "morning" } },
    { id: "a", title: "Rösti", scheduled: { plan_date: "2026-12-20", meal_type: "morning" } },
    { id: "c", title: "Lasagne" },
  ]);
  assert.deepEqual(dashboardMenuRows([], [], 8), []);
  assert.equal(dashboardMenuRows([...upcoming], [], 1).length, 1);
});

test("agenda caps both sections together at ten and uses spare places", () => {
  const events = Array.from({ length: 12 }, (_, i) => "event-" + i);
  const meals = Array.from({ length: 12 }, (_, i) => "meal-" + i);
  const full = dashboardAgendaPreview(events, meals);
  assert.deepEqual(full.events, events.slice(0, 5));
  assert.deepEqual(full.meals, meals.slice(0, 5));
  const uneven = dashboardAgendaPreview(events.slice(0, 2), meals);
  assert.deepEqual(uneven.events, events.slice(0, 2));
  assert.deepEqual(uneven.meals, meals.slice(0, 8));
  assert.deepEqual(dashboardAgendaPreview([], meals).meals, meals.slice(0, 10));
  assert.deepEqual(dashboardAgendaPreview(events, []).events, events.slice(0, 10));
  assert.deepEqual(dashboardAgendaPreview([], []), { events: [], meals: [] });
});
