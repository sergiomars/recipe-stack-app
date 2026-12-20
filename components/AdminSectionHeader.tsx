"use client";

import Link from "next/link";
import { createClient } from "@/lib/supabase";
import styles from "./AdminSectionHeader.module.css";

type AdminBack = { href: string; label: string };

export default function AdminSectionHeader({ title, adminEmail, back = { href: "/admin", label: "Adminbereich" } }: {
  title: string;
  adminEmail: string;
  back?: AdminBack | null;
}) {
  async function logout() {
    await createClient().auth.signOut();
    window.location.href = "/admin/login";
  }

  return <header className={styles.header} data-admin-header>
    <div className={styles.bar}>
      {back ? <Link className={styles.back} href={back.href}><span aria-hidden="true">←</span> {back.label}</Link> : <span className={styles.account}>{adminEmail}</span>}
      <div className={styles.actions}>
        {back && <span className={styles.account}>{adminEmail}</span>}
        <Link className="btn secondary" href="/"><span aria-hidden="true">↗</span> Zur App</Link>
        <button className="btn secondary" onClick={logout}>Abmelden</button>
      </div>
    </div>
    <h1>{title}</h1>
  </header>;
}
