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

export function recipeListHref({ types, origins, privateOnly, query }: {
  types: string[];
  origins: string[];
  privateOnly: boolean;
  query: string;
}) {
  const params = new URLSearchParams();
  const cleanQuery = readRecipeQuery(query);
  if (cleanQuery) params.set("q", cleanQuery);
  types.forEach(id => params.append("type", id));
  origins.forEach(id => params.append("origin", id));
  if (privateOnly) params.set("visibility", "private");
  return params.size ? `/recipes?${params}` : "/recipes";
}
