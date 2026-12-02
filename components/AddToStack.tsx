"use client";

import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase";
import { showToast } from "@/lib/toast";
import { RECIPE_BASE_SERVINGS } from "@/lib/recipe-portions";

export default function AddToStack({ recipeId }: { recipeId: string }) {
  const [open, setOpen] = useState(false);
  const [servings, setServings] = useState(String(RECIPE_BASE_SERVINGS));
  const [busy, setBusy] = useState(false);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const servingCount = Number(servings);
    if (!Number.isInteger(servingCount) || servingCount < 1 || servingCount > 99) {
      showToast("Die Personenzahl muss zwischen 1 und 99 liegen.", "error");
      return;
    }
    setBusy(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { window.location.href = "/login"; setBusy(false); return; }
    const { data: existing, error: lookupError } = await supabase.from("recipe_stack").select("id").eq("recipe_id", recipeId).maybeSingle();
    if (lookupError) { showToast(lookupError.message, "error"); setBusy(false); return; }
    if (existing) { showToast("Dieses Rezept ist bereits in deinen Menüs.", "info"); setOpen(false); setBusy(false); return; }
    const { data: stack, error: stackError } = await supabase.from("recipe_stack").select("position").order("position", { ascending: false }).limit(1);
    if (stackError) { showToast(stackError.message, "error"); setBusy(false); return; }
    const position = (stack?.[0]?.position ?? 0) + 1;
    const { error } = await supabase.from("recipe_stack").insert({ recipe_id: recipeId, position, servings: servingCount });
    if (error) showToast(error.message, "error");
    else { showToast(`Rezept für ${servingCount} ${servingCount === 1 ? "Person" : "Personen"} in deine Menüs eingeplant.`); setOpen(false); }
    setBusy(false);
  }

  return <>
    <button className="btn" onClick={() => setOpen(true)}>+ Einplanen</button>
    {open && <div className="calendar-dialog-overlay" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setOpen(false); }}>
      <section className="calendar-event-dialog" role="dialog" aria-modal="true" aria-labelledby="add-to-stack-title">
        <div className="calendar-dialog-heading"><div><span className="eyebrow">DEIN MENÜ</span><h2 id="add-to-stack-title">Rezept einplanen</h2></div><button className="icon-button" type="button" onClick={() => setOpen(false)} disabled={busy} aria-label="Schliessen">×</button></div>
        <p className="muted">Das Rezept ist auf 4 Personen ausgelegt. Für dein Menü kannst du die Menge anpassen.</p>
        <form className="calendar-dialog-form" onSubmit={add}>
          <label><span>Personen im Menü</span><input autoFocus type="number" min="1" max="99" step="1" required value={servings} onChange={event => setServings(event.target.value)} /></label>
          <div className="calendar-dialog-actions"><button className="btn secondary" type="button" onClick={() => setOpen(false)} disabled={busy}>Abbrechen</button><button className="btn" disabled={busy}>{busy ? "Wird eingeplant…" : "Zum Menü hinzufügen"}</button></div>
        </form>
      </section>
    </div>}
  </>;
}
