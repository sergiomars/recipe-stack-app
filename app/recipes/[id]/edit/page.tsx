import OwnRecipeEditor from "@/components/OwnRecipeEditor";

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OwnRecipeEditor recipeId={id} />;
}
