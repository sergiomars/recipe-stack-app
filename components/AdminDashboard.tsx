"use client";

import Link from "next/link";
import { createClient } from "@/lib/supabase";

const sections = [
  { href: "/admin/users", icon: "♙", label: "Benutzer", description: "Konten einladen, sperren und verwalten.", action: "Benutzer öffnen" },
  { href: "/admin/recipes", icon: "◉", label: "Rezepte", description: "Rezepte, Zutaten und Zubereitung bearbeiten.", action: "Rezepte öffnen" },
  { href: "/admin/recipe-publications", icon: "↗", label: "Rezeptfreigaben", description: "Nutzerrezepte in das öffentliche Grundset aufnehmen.", action: "Freigaben öffnen" },
  { href: "/admin/recipe-types", icon: "◈", label: "Rezeptarten", description: "Pasta, Salate und weitere Arten pflegen.", action: "Rezeptarten öffnen" },
  { href: "/admin/recipe-origins", icon: "◎", label: "Rezept-Herkünfte", description: "Küchen und Herkünfte der Rezepte pflegen.", action: "Herkünfte öffnen" },
  { href: "/admin/ingredients", icon: "✳", label: "Einkaufszutaten", description: "Grundset und Standardkategorien der Zutaten pflegen.", action: "Zutaten öffnen" },
];

export default function AdminDashboard({ adminEmail }: { adminEmail: string }) {
  async function logout() {
    await createClient().auth.signOut();
    window.location.href = "/admin/login";
  }

  return <main className="container admin-page admin-home">
    <header className="admin-home-header">
      <Link href="/" className="admin-home-brand"><img src="/icon.svg" alt="" width="38" height="38" /><span>Admin</span></Link>
      <div className="admin-header-actions"><span className="admin-email">{adminEmail}</span><Link className="btn secondary admin-exit-link" href="/"><span aria-hidden="true">↗</span> Zur App</Link><button className="btn secondary" onClick={logout}>Abmelden</button></div>
    </header>

    <section className="admin-welcome">
      <span className="admin-welcome-label"><span /> ADMINISTRATION</span>
      <h1>Alles im Blick.</h1>
      <p>Verwalte hier Benutzer und Inhalte an einem Ort.</p>
    </section>

    <section className="admin-dashboard-grid" aria-label="Verwaltungsbereiche">
      {sections.map((section, index) => <Link key={section.href} href={section.href} className={`admin-dashboard-card admin-dashboard-card-${index + 1}`}>
        <span className="admin-dashboard-card-top"><span className="admin-dashboard-icon" aria-hidden="true">{section.icon}</span><span className="admin-dashboard-number">0{index + 1}</span></span>
        <span className="admin-dashboard-card-copy"><strong>{section.label}</strong><small>{section.description}</small></span>
        <span className="admin-dashboard-action">{section.action}<span aria-hidden="true">↗</span></span>
      </Link>)}
    </section>

    <footer className="admin-home-footer"><span>Angemeldet als <strong>{adminEmail}</strong></span><span className="admin-secure-label"><span /> Adminzugang aktiv</span></footer>
  </main>;
}
