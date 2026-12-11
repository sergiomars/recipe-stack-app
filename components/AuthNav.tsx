"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase";

type Account = { email: string | null; firstName: string; lastName: string };

function accountFromUser(user: User | null): Account | null {
  if (!user) return null;
  return {
    email: user.email ?? null,
    firstName: typeof user.user_metadata.first_name === "string" ? user.user_metadata.first_name : "",
    lastName: typeof user.user_metadata.last_name === "string" ? user.user_metadata.last_name : "",
  };
}

export default function AuthNav() {
  const [account, setAccount] = useState<Account | null>(null);
  const [loaded, setLoaded] = useState(false);
  const supabase = createClient();
  const router = useRouter();
  const menuRef = useRef<HTMLDetailsElement>(null);
  const avatarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setAccount(accountFromUser(data.user));
      setLoaded(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccount(accountFromUser(session?.user ?? null));
      setLoaded(true);
    });
    return () => subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    function dismissOutside(event: Event) {
      const menu = menuRef.current;
      if (menu?.open && !event.composedPath().includes(menu)) menu.open = false;
    }
    function dismissOnEscape(event: KeyboardEvent) {
      const menu = menuRef.current;
      if (event.key !== "Escape" || event.defaultPrevented || !menu?.open) return;
      const focusWasInside = menu.contains(document.activeElement);
      menu.open = false;
      if (focusWasInside) avatarRef.current?.focus();
    }
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("click", dismissOutside, true);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("click", dismissOutside, true);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, []);

  function closeMenu() {
    if (menuRef.current) menuRef.current.open = false;
  }

  async function logout() {
    closeMenu();
    await supabase.auth.signOut();
    setAccount(null);
    router.replace("/login");
    router.refresh();
  }

  if (!loaded) return null;

  if (!account) return <Link className="login-link" href="/login" aria-label="Anmelden">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.6-3.4 3.1-5.2 7-5.2s6.4 1.8 7 5.2"/></svg>
    <span>Anmelden</span>
  </Link>;

  const initials = `${account.firstName[0] ?? ""}${account.lastName[0] ?? ""}`.toLocaleUpperCase("de-CH")
    || (account.email?.slice(0, 2) ?? "?").toLocaleUpperCase("de-CH");
  const fullName = [account.firstName, account.lastName].filter(Boolean).join(" ");

  return <>
    <Link href="/stack">Menüs</Link>
    <Link href="/shopping">Einkauf</Link>
    <Link href="/lists">Listen</Link>
    <Link href="/calendar">Kalender</Link>
    <details ref={menuRef} className="account-menu">
      <summary ref={avatarRef} className="account-avatar" aria-label={`Konto${fullName ? ` von ${fullName}` : ""}`} title={fullName || account.email || "Konto"}>{initials}</summary>
      <div className="account-popover">
        <strong>{fullName || "Dein Konto"}</strong>
        {account.email && <span className="account-email">{account.email}</span>}
        <Link className="account-profile-link" href="/profile" onClick={closeMenu}>Profil bearbeiten</Link>
        <button className="account-logout" onClick={logout}>Abmelden</button>
      </div>
    </details>
  </>;
}
