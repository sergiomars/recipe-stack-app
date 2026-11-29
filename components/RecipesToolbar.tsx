"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Category = { id: string; name: string };

export default function RecipesToolbar({ categories, selectedCategoryIds, canCreateRecipe }: { categories: Category[]; selectedCategoryIds: string[]; canCreateRecipe: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = useState(selectedCategoryIds);
  const [open, setOpen] = useState(false);

  useEffect(() => { setDraft(selectedCategoryIds); }, [selectedCategoryIds]);

  function toggleCategory(id: string) {
    setDraft(current => current.includes(id) ? current.filter(categoryId => categoryId !== id) : [...current, id]);
  }

  function applyFilters() {
    const params = new URLSearchParams();
    draft.forEach(id => params.append("category", id));
    const query = params.toString();
    router.push(query ? `/recipes?${query}` : "/recipes");
  }

  return <div className="recipes-toolbar">
    <details className="recipe-filter-menu" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="btn secondary recipe-filter-button" aria-label="Filter öffnen" title="Filter öffnen">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10m-7 6h4"/><circle cx="8" cy="6" r="1.5" fill="currentColor"/><circle cx="15" cy="12" r="1.5" fill="currentColor"/><circle cx="11" cy="18" r="1.5" fill="currentColor"/></svg>
        <span>Filter</span>{selectedCategoryIds.length > 0 && <span className="recipe-filter-count">{selectedCategoryIds.length}</span>}
      </summary>
      <div className="recipe-filter-popover">
        <div className="recipe-filter-popover-heading"><strong>Filter</strong><button type="button" className="text-button" onClick={() => setDraft([])} disabled={!draft.length}>Zurücksetzen</button></div>
        <div className="recipe-filter-group"><span className="recipe-filter-label">Kategorien <small>Mehrfachauswahl</small></span>
          {categories.length ? <div className="recipe-filter-options">{categories.map(category => <label key={category.id} className="recipe-filter-option"><input type="checkbox" checked={draft.includes(category.id)} onChange={() => toggleCategory(category.id)} /><span>{category.name}</span></label>)}</div> : <p className="muted">Noch keine Kategorien vorhanden.</p>}
        </div>
        <div className="recipe-filter-future"><span>Weitere Filter</span><small>Weitere Möglichkeiten kommen später dazu.</small><b>Bald verfügbar</b></div>
        <button type="button" className="btn recipe-filter-apply" onClick={applyFilters}>Filter anwenden</button>
      </div>
    </details>
    {canCreateRecipe && <Link className="btn" href="/recipes/new">+ Rezept</Link>}
  </div>;
}
