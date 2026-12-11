"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { recipeListHref, RECIPE_QUERY_MAX_LENGTH } from "@/lib/recipe-search";

type Classification = { id: string; name: string; kind: "type" | "origin" };

export default function RecipesToolbar({ recipeQuery, categories, selectedTypeIds, selectedOriginIds, canCreateRecipe, showPrivateRecipesFilter, privateRecipesOnly }: { recipeQuery: string; categories: Classification[]; selectedTypeIds: string[]; selectedOriginIds: string[]; canCreateRecipe: boolean; showPrivateRecipesFilter: boolean; privateRecipesOnly: boolean }) {
  const router = useRouter();
  const [searchDraft, setSearchDraft] = useState(recipeQuery);
  const [types, setTypes] = useState(selectedTypeIds);
  const [origins, setOrigins] = useState(selectedOriginIds);
  const [privateOnly, setPrivateOnly] = useState(privateRecipesOnly);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => setSearchDraft(recipeQuery), [recipeQuery]);
  useEffect(() => { setTypes(selectedTypeIds); setOrigins(selectedOriginIds); setPrivateOnly(privateRecipesOnly); }, [selectedTypeIds, selectedOriginIds, privateRecipesOnly]);
  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) { if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setOpen(false); }
    function closeOnEscape(event: KeyboardEvent) { if (event.key === "Escape") setOpen(false); }
    document.addEventListener("pointerdown", closeOutside); document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeOnEscape); };
  }, [open]);

  function apply(nextTypes: string[], nextOrigins: string[], nextPrivate: boolean, query = recipeQuery) {
    router.replace(recipeListHref({ types: nextTypes, origins: nextOrigins, privateOnly: nextPrivate, query }), { scroll: false });
  }
  function toggle(id: string, kind: "type" | "origin") {
    const current = kind === "type" ? types : origins;
    const next = current.includes(id) ? current.filter(value => value !== id) : [...current, id];
    const nextTypes = kind === "type" ? next : types;
    const nextOrigins = kind === "origin" ? next : origins;
    if (kind === "type") setTypes(next); else setOrigins(next);
    apply(nextTypes, nextOrigins, privateOnly);
  }
  function togglePrivate() { const next = !privateOnly; setPrivateOnly(next); apply(types, origins, next); }
  const selectedCount = selectedTypeIds.length + selectedOriginIds.length + Number(privateRecipesOnly);

  return <div className="recipes-toolbar">
    <form className="recipe-name-search" role="search" aria-label="Rezeptsuche" onSubmit={event => {
      event.preventDefault();
      apply(types, origins, privateOnly, searchDraft);
    }}>
      <input type="search" name="q" aria-label="Nach Rezeptname suchen" placeholder="Rezept suchen…" enterKeyHint="search" maxLength={RECIPE_QUERY_MAX_LENGTH} value={searchDraft} onChange={event => setSearchDraft(event.target.value)} />
      {(recipeQuery || searchDraft) && <button type="button" aria-label="Suche leeren" title="Suche leeren" onClick={() => {
        setSearchDraft("");
        if (recipeQuery) apply(types, origins, privateOnly, "");
      }}>×</button>}
      <button type="submit" aria-label="Suchen" title="Suchen">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/></svg>
      </button>
    </form>
    <details ref={menuRef} className="recipe-filter-menu" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="btn secondary recipe-filter-button" aria-label="Filter öffnen" title="Filter öffnen">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10m-7 6h4"/><circle cx="8" cy="6" r="1.5" fill="currentColor"/><circle cx="15" cy="12" r="1.5" fill="currentColor"/><circle cx="11" cy="18" r="1.5" fill="currentColor"/></svg>
        <span>Filter</span>{selectedCount > 0 && <span className="recipe-filter-count">{selectedCount}</span>}
      </summary>
      <div className="recipe-filter-popover">
        <div className="recipe-filter-popover-heading"><strong>Filter</strong><button type="button" className="text-button" onClick={() => { setTypes([]); setOrigins([]); setPrivateOnly(false); apply([], [], false); }} disabled={!types.length && !origins.length && !privateOnly}>Zurücksetzen</button></div>
        {(["type", "origin"] as const).map(kind => {
          const options = categories.filter(item => item.kind === kind);
          const selected = kind === "type" ? types : origins;
          const label = kind === "type" ? "Rezeptart" : "Rezept-Herkunft";
          return <div className="recipe-filter-group" key={kind}><span className="recipe-filter-label">{label}</span>
            {options.length ? <div className="recipe-filter-options">{options.map(item => <label key={item.id} className="recipe-filter-option"><input type="checkbox" checked={selected.includes(item.id)} onChange={() => toggle(item.id, kind)} /><span>{item.name}</span></label>)}</div> : <p className="muted">Noch keine {kind === "type" ? "Rezeptarten" : "Herkünfte"} vorhanden.</p>}
          </div>;
        })}
        {showPrivateRecipesFilter && <div className="recipe-filter-group recipe-owner-filter-group"><span className="recipe-filter-label">Sichtbarkeit</span><label className="recipe-filter-option"><input type="checkbox" checked={privateOnly} onChange={togglePrivate} /><span>Nur für dich</span></label></div>}
      </div>
    </details>
    {canCreateRecipe && <Link className="btn" href="/recipes/new">+ Rezept</Link>}
  </div>;
}
