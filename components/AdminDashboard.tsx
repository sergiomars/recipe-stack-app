"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { showToast } from "@/lib/toast";

type AdminUser = {
  id: string;
  email: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  isSuspended: boolean;
  isAdmin: boolean;
};

async function getError(response: Response) {
  const body = await response.json().catch(() => ({}));
  return body.error ?? body.message ?? "Unbekannter Fehler.";
}

export default function AdminDashboard({ adminEmail }: { adminEmail: string }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadUsers() {
    const response = await fetch("/api/admin/users");
    if (!response.ok) { showToast(await getError(response), "error"); return; }
    const body = await response.json();
    setUsers(body.users);
  }

  useEffect(() => { loadUsers(); }, []);

  async function inviteUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    const response = await fetch("/api/admin/users", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: inviteEmail }),
    });
    if (!response.ok) showToast(await getError(response), "error");
    else { const body = await response.json(); showToast(body.message); setInviteEmail(""); await loadUsers(); }
    setBusy(false);
  }

  async function userAction(user: AdminUser, action: "ban" | "unban" | "delete") {
    if (action === "delete" && !window.confirm(`Benutzer ${user.email ?? user.id} endgültig löschen? Seine Einkaufsliste und geplanten Menüs werden ebenfalls gelöscht.`)) return;
    setBusy(true);
    const response = action === "delete"
      ? await fetch(`/api/admin/users?id=${encodeURIComponent(user.id)}`, { method: "DELETE" })
      : await fetch("/api/admin/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: user.id, action }) });
    if (!response.ok) showToast(await getError(response), "error");
    else { const body = await response.json(); showToast(body.message); await loadUsers(); }
    setBusy(false);
  }

  async function logout() {
    await createClient().auth.signOut();
    window.location.href = "/admin/login";
  }

  return (
    <main className="container admin-page">
      <header className="admin-header">
        <div><span className="badge">Administration</span><h1>Adminbereich</h1><p className="muted">Angemeldet als {adminEmail}</p></div>
        <button className="btn secondary" onClick={logout}>Abmelden</button>
      </header>

      <section className="admin-shortcuts" aria-label="Verwaltungsbereiche">
        <Link className="admin-shortcut" href="/admin/recipes">
          <span className="admin-shortcut-icon" aria-hidden="true">🍲</span>
          <span><strong>Rezepte verwalten</strong><small>Inhalte bearbeiten, prüfen und entfernen</small></span>
          <span className="admin-shortcut-arrow" aria-hidden="true">→</span>
        </Link>
        <Link className="admin-shortcut" href="/admin/categories">
          <span className="admin-shortcut-icon" aria-hidden="true">◈</span>
          <span><strong>Kategorien verwalten</strong><small>Kategorien erstellen und übersichtlich pflegen</small></span>
          <span className="admin-shortcut-arrow" aria-hidden="true">→</span>
        </Link>
      </section>

      <section className="card admin-users-card">
        <div className="admin-section-title"><div><span className="eyebrow">KONTEN</span><h2>Benutzer</h2></div><span className="admin-count">{users.length}</span></div>
        <form className="admin-invite-form" onSubmit={inviteUser}>
          <input type="email" required placeholder="E-Mail für Einladung" value={inviteEmail} onChange={event => setInviteEmail(event.target.value)} />
          <button className="btn" disabled={busy}>{busy ? "Bitte warten…" : "Einladung senden"}</button>
        </form>
        <p className="muted">Neue Benutzer erhalten eine E-Mail, über die sie ihr Konto einrichten.</p>
        <ul className="list admin-user-list">{users.map(user => {
          const isBanned = user.isSuspended;
          return <li key={user.id}>
            <div><strong>{user.email ?? "Ohne E-Mail"}</strong>{user.isAdmin && <span className="badge">Admin</span>}<br/><small className="muted">Erstellt: {new Date(user.createdAt).toLocaleDateString("de-CH")}{user.lastSignInAt ? ` · Zuletzt aktiv: ${new Date(user.lastSignInAt).toLocaleDateString("de-CH")}` : " · Noch nie angemeldet"}{isBanned ? " · Gesperrt" : ""}</small></div>
            {!user.isAdmin && <div className="row"><button className="btn secondary" disabled={busy} onClick={() => userAction(user, isBanned ? "unban" : "ban")}>{isBanned ? "Entsperren" : "Sperren"}</button><button className="btn danger" disabled={busy} onClick={() => userAction(user, "delete")}>Löschen</button></div>}
          </li>;
        })}</ul>
      </section>
    </main>
  );
}
