import assert from "node:assert/strict";
import { test } from "node:test";
import { dashboardWeek, makeShoppingOverview, sortDashboardMeals } from "../lib/home-dashboard";

test("seven-day dashboard window uses the Swiss date even around midnight and daylight saving", () => {
  assert.deepEqual(dashboardWeek(new Date("2026-03-28T23:30:00Z")), {
    today: "2026-03-29", tomorrow: "2026-03-30", end: "2026-04-05",
  });
  assert.equal(dashboardWeek(new Date("2026-12-31T23:30:00Z")).today, "2027-01-01");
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
