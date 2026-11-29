"use client";

import { FormEvent, useEffect, useState } from "react";
import AdminSectionHeader from "@/components/AdminSectionHeader";
import { showToast } from "@/lib/toast";
import { compareAlphabetically } from "@/lib/alphabetical";
import { useConfirm } from "@/components/ConfirmDialogProvider";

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

export default function AdminUsersDashboard({ adminEmail }: { adminEmail: string }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();

  async function loadUsers() {
    const response = await fetch("/api/admin/users");
    if (!response.ok) { showToast(await getError(response), "error"); return; }
    setUsers(((await response.json()).users as AdminUser[]).sort((a,b)=>compareAlphabetically(a.email ?? "",b.email ?? "")));
  }
  useEffect(() => { loadUsers(); }, []);

  async function inviteUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    const response = await fetch("/api/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: inviteEmail }) });
    if (!response.ok) showToast(await getError(response), "error");
    else { const body = await response.json(); showToast(body.message); setInviteEmail(""); await loadUsers(); }
    setBusy(false);
  }

  async function userAction(user: AdminUser, action: "ban" | "unban" | "delete") {
    if (action === "delete" && !await confirm({ title: "Benutzer löschen?", message: `Benutzer ${user.email ?? user.id} endgültig löschen? Seine Einkaufsliste und geplanten Menüs werden ebenfalls gelöscht.` })) return;
    setBusy(true);
    const response = action === "delete"
      ? await fetch(`/api/admin/users?id=${encodeURIComponent(user.id)}`, { method: "DELETE" })
      : await fetch("/api/admin/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: user.id, action }) });
    if (!response.ok) showToast(await getError(response), "error");
    else { const body = await response.json(); showToast(body.message); await loadUsers(); }
    setBusy(false);
  }

  return <main className="container admin-page">
    <AdminSectionHeader adminEmail={adminEmail} title="Benutzer verwalten" description="Konten einladen, Zugänge verwalten und den Status im Blick behalten." />
    <section className="card admin-management-card">
      <div className="admin-section-title"><div><span className="eyebrow">KONTEN</span><h2>Benutzer</h2><p className="muted">Neue Benutzer erhalten per E-Mail einen Link zur Einrichtung ihres Kontos.</p></div><span className="admin-count">{users.length}</span></div>
      <form className="admin-invite-form" onSubmit={inviteUser}>
        <input type="email" required placeholder="E-Mail für Einladung" value={inviteEmail} onChange={event => setInviteEmail(event.target.value)} />
        <button className="btn" disabled={busy}>{busy ? "Bitte warten…" : "Einladung senden"}</button>
      </form>
      {users.length ? <ul className="list admin-user-list">{users.map(user => {
        const isBanned = user.isSuspended;
        return <li key={user.id}>
          <div className="admin-user-summary"><div className="admin-user-avatar" aria-hidden="true">{(user.email ?? "?").slice(0, 1).toUpperCase()}</div><div><strong>{user.email ?? "Ohne E-Mail"}</strong><div className="admin-user-meta"><span>{user.lastSignInAt ? `Zuletzt aktiv ${new Date(user.lastSignInAt).toLocaleDateString("de-CH")}` : "Noch nie angemeldet"}</span>{user.isAdmin && <span className="badge">Admin</span>}{isBanned && <span className="admin-status-suspended">Gesperrt</span>}</div></div></div>
          {!user.isAdmin && <div className="row"><button className="btn secondary" disabled={busy} onClick={() => userAction(user, isBanned ? "unban" : "ban")}>{isBanned ? "Entsperren" : "Sperren"}</button><button className="btn danger" disabled={busy} onClick={() => userAction(user, "delete")}>Löschen</button></div>}
        </li>;
      })}</ul> : <div className="admin-empty"><strong>Noch keine Benutzer</strong><span>Lade mit dem Formular den ersten Benutzer ein.</span></div>}
    </section>
  </main>;
}
