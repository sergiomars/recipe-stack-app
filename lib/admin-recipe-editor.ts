export type AdminRecipeCategory = { id: string; name: string; kind: "type" | "origin" };

export type AdminRecipeSummary = {
  id: string;
  title: string;
  created_by: string | null;
  created_by_name: string | null;
  is_published: boolean;
  categories: { category: AdminRecipeCategory | AdminRecipeCategory[] | null }[];
};

export type AdminRecipe = AdminRecipeSummary & {
  description: string | null;
  ingredients: { id: number; name: string; amount: string | null; unit: string | null }[];
  steps: { id: number; step_number: number; description: string }[];
};

export async function getAdminRecipeError(response: Response) {
  const body = await response.json().catch(() => ({}));
  return body.error ?? body.message ?? "Unbekannter Fehler.";
}
