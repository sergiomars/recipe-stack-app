"use client";

import Link from "next/link";
import { createClient } from "@/lib/supabase";

export default function AdminSectionHeader({ title, description, adminEmail }: { title: string; description: string; adminEmail: string }) {
  async function logout() {
    await createClient().auth.signOut();
    window.location.href = "/admin/login";
  }

  return <header className="admin-header admin-subpage-header">
    <div><Link className="admin-back-link" href="/admin">← Adminbereich</Link><span className="badge">Administration</span><h1>{title}</h1><p className="muted">{description}</p></div>
    <div className="admin-header-actions"><span className="admin-email">{adminEmail}</span><Link className="btn secondary admin-exit-link" href="/"><span aria-hidden="true">↗</span> Zur App</Link><button className="btn secondary" onClick={logout}>Abmelden</button></div>
  </header>;
}
