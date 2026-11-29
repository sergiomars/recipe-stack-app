"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Category = { id: string; name: string };

export default function RecipesToolbar({ categories, selectedCategoryIds, canCreateRecipe, showOwnRecipesFilter, ownRecipesOnly }: { categories: Category[]; selectedCategoryIds: string[]; canCreateRecipe: boolean; showOwnRecipesFilter: boolean; ownRecipesOnly: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = useState(selectedCategoryIds);
  const [draftOwnOnly, setDraftOwnOnly] = useState(ownRecipesOnly);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => { setDraft(selectedCategoryIds); setDraftOwnOnly(ownRecipesOnly); }, [selectedCategoryIds, ownRecipesOnly]);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  function applyFilters(categoryIds: string[], ownOnly: boolean) {
    const params = new URLSearchParams();
    categoryIds.forEach(id => params.append("category", id));
    if (ownOnly) params.set("createdBy", "me");
    const query = params.toString();
    router.replace(query ? `/recipes?${query}` : "/recipes");
  }

  function toggleCategory(id: string) {
    const next = draft.includes(id) ? draft.filter(categoryId => categoryId !== id) : [...draft, id];
    setDraft(next);
    applyFilters(next, draftOwnOnly);
  }

  function toggleOwnOnly() {
    const next = !draftOwnOnly;
    setDraftOwnOnly(next);
    applyFilters(draft, next);
  }

  return <div className="recipes-toolbar">
    <details ref={menuRef} className="recipe-filter-menu" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="btn secondary recipe-filter-button" aria-label="Filter öffnen" title="Filter öffnen">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10m-7 6h4"/><circle cx="8" cy="6" r="1.5" fill="currentColor"/><circle cx="15" cy="12" r="1.5" fill="currentColor"/><circle cx="11" cy="18" r="1.5" fill="currentColor"/></svg>
        <span>Filter</span>{selectedCategoryIds.length + Number(ownRecipesOnly) > 0 && <span className="recipe-filter-count">{selectedCategoryIds.length + Number(ownRecipesOnly)}</span>}
      </summary>
      <div className="recipe-filter-popover">
        <div className="recipe-filter-popover-heading"><strong>Filter</strong><button type="button" className="text-button" onClick={() => { setDraft([]); setDraftOwnOnly(false); applyFilters([], false); }} disabled={!draft.length && !draftOwnOnly}>Zurücksetzen</button></div>
        <div className="recipe-filter-group"><span className="recipe-filter-label">Kategorien <small>Mehrfachauswahl</small></span>
          {categories.length ? <div className="recipe-filter-options">{categories.map(category => <label key={category.id} className="recipe-filter-option"><input type="checkbox" checked={draft.includes(category.id)} onChange={() => toggleCategory(category.id)} /><span>{category.name}</span></label>)}</div> : <p className="muted">Noch keine Kategorien vorhanden.</p>}
        </div>
        {showOwnRecipesFilter && <div className="recipe-filter-group recipe-owner-filter-group"><span className="recipe-filter-label">Ersteller</span><label className="recipe-filter-option"><input type="checkbox" checked={draftOwnOnly} onChange={toggleOwnOnly} /><span>Von dir erstellt</span></label></div>}
        <div className="recipe-filter-future"><span>Weitere Filter</span><b>Bald verfügbar</b></div>
      </div>
    </details>
    {canCreateRecipe && <Link className="btn" href="/recipes/new">+ Rezept</Link>}
  </div>;
}
