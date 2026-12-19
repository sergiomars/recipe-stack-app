export const RECIPE_QUERY_MAX_LENGTH = 120;

export function readRecipeQuery(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] ?? "" : value ?? "").trim().slice(0, RECIPE_QUERY_MAX_LENGTH).trimEnd();
}

function searchKey(value: string) {
  return value.toLocaleLowerCase("de-CH").normalize("NFKD").replace(/\p{M}+/gu, "").replace(/\s+/g, " ").trim();
}

export function recipeTitleMatches(title: string, query: string) {
  return searchKey(title).includes(searchKey(query));
}

export function recipeListHref({ types, origins, privateOnly, query, page = 1, favoritePage = 1 }: {
  types: string[];
  origins: string[];
  privateOnly: boolean;
  query: string;
  page?: number;
  favoritePage?: number;
}) {
  const params = new URLSearchParams();
  const cleanQuery = readRecipeQuery(query);
  if (cleanQuery) params.set("q", cleanQuery);
  types.forEach(id => params.append("type", id));
  origins.forEach(id => params.append("origin", id));
  if (privateOnly) params.set("visibility", "private");
  if (page > 1) params.set("page", String(page));
  if (favoritePage > 1) params.set("favoriten", String(favoritePage));
  return params.size ? `/recipes?${params}` : "/recipes";
}

export const RECIPE_CARDS_PER_PAGE = 16;

export function recipeCardPage<T>(items: T[], rawPage: string | string[] | undefined) {
  const totalPages = Math.max(1, Math.ceil(items.length / RECIPE_CARDS_PER_PAGE));
  const parsed = typeof rawPage === "string" && /^\d+$/.test(rawPage) ? Number(rawPage) : 1;
  const page = Math.max(1, Math.min(parsed, totalPages));
  const start = (page - 1) * RECIPE_CARDS_PER_PAGE;
  return { items: items.slice(start, start + RECIPE_CARDS_PER_PAGE), page, totalPages };
}
