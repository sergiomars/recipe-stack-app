"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

type Category = { id: string; name: string };

export default function RecipesToolbar({ categories, selectedCategoryId }: { categories: Category[]; selectedCategoryId: string }) {
  const router = useRouter();
  return <div className="recipes-toolbar">
    <label className="recipes-category-filter">
      <span className="sr-only">Rezepte nach Kategorie filtern</span>
      <select aria-label="Rezepte nach Kategorie filtern" value={selectedCategoryId} onChange={event => {
        const categoryId = event.target.value;
        router.push(categoryId ? `/recipes?category=${encodeURIComponent(categoryId)}` : "/recipes");
      }}>
        <option value="">Alle Kategorien</option>
        {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
      </select>
    </label>
    <Link className="btn" href="/recipes/new">+ Rezept</Link>
  </div>;
}
