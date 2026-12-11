import { shoppingCategories, shoppingCategoryFor, type ShoppingCategoryLookup } from "./shopping-categories";

export const DASHBOARD_TIME_ZONE = "Europe/Zurich";
export const dashboardMealSlots = { morning: "Morgens", lunch: "Mittags", evening: "Abends" } as const;
export type DashboardMealSlot = keyof typeof dashboardMealSlots;
const mealOrder: Record<DashboardMealSlot, number> = { morning: 0, lunch: 1, evening: 2 };
const dayKeyFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: DASHBOARD_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
});

export function dashboardDateKey(date: Date) {
  return dayKeyFormatter.format(date);
}

function offsetDateKey(dateKey: string, days: number) {
  const day = new Date(dateKey + "T12:00:00Z");
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

export function dashboardWeek(now: Date) {
  const today = dashboardDateKey(now);
  return { today, tomorrow: offsetDateKey(today, 1), end: offsetDateKey(today, 7) };
}

export function sortDashboardMeals<T extends { plan_date: string; meal_type: DashboardMealSlot }>(meals: T[]) {
  return [...meals].sort((a, b) => a.plan_date.localeCompare(b.plan_date) || mealOrder[a.meal_type] - mealOrder[b.meal_type]);
}

export function makeShoppingOverview(
  items: { name: string; checked: boolean }[], defaults: ShoppingCategoryLookup, overrides: ShoppingCategoryLookup,
) {
  const groups = shoppingCategories.map(category => ({ ...category, count: 0 }));
  const byId = new Map(groups.map(group => [group.id, group]));
  let done = 0;
  for (const item of items) {
    if (item.checked) {
      done++;
    } else {
      const group = byId.get(shoppingCategoryFor(item.name, defaults, overrides));
      if (group) group.count++;
    }
  }
  return { total: items.length, open: items.length - done, done, groups: groups.filter(group => group.count > 0) };
}
