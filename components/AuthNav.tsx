"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase";
import useMobileTabSwipe, { type SwipeControls } from "@/components/useMobileTabSwipe";

type Account = { email: string | null; firstName: string; lastName: string };

function accountFromUser(user: User | null): Account | null {
  if (!user) return null;
  return {
    email: user.email ?? null,
    firstName: typeof user.user_metadata.first_name === "string" ? user.user_metadata.first_name : "",
    lastName: typeof user.user_metadata.last_name === "string" ? user.user_metadata.last_name : "",
  };
}

const primaryLinks = [
  { href: "/", label: "Start", icon: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" },
  { href: "/recipes", label: "Rezepte", icon: "M12 7a7 7 0 0 0-9-2v14a7 7 0 0 1 9 2 7 7 0 0 1 9-2V5a7 7 0 0 0-9 2Zm0 0v14" },
  { href: "/stack", label: "Menüs", icon: "M3 19h18M4 15h16a8 8 0 0 0-16 0Zm8-8V4m-1 0h2" },
  { href: "/shopping", label: "Einkauf", icon: "M3 9h18l-2 10H5ZM8 9l4-6 4 6m-6 4v3m4-3v3" },
  { href: "/lists", label: "Listen", icon: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" },
  { href: "/calendar", label: "Kalender", icon: "M7 3v4m10-4v4M4 10h16M5 5h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4 9h.01m3 0h.01m3 0h.01m-6 3h.01m3 0h.01" },
] as const;
const guestLinks = primaryLinks.slice(0, 2);

export default function AuthNav({ pathname, swipe }: { pathname: string; swipe: SwipeControls }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [loaded, setLoaded] = useState(false);
  const supabase = createClient();
  const router = useRouter();
  const menuRef = useRef<HTMLDetailsElement>(null);
  const avatarRef = useRef<HTMLElement>(null);

  const setSwipeAccount = swipe.setAccount;
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setSwipeAccount(data.user?.id ?? null);
      setAccount(accountFromUser(data.user));
      setLoaded(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSwipeAccount(session?.user?.id ?? null);
      setAccount(accountFromUser(session?.user ?? null));
      setLoaded(true);
    });
    return () => subscription.unsubscribe();
  }, [supabase, setSwipeAccount]);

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
    setSwipeAccount(null);
    await supabase.auth.signOut();
    setAccount(null);
    router.replace("/login");
    router.refresh();
  }

  const links = account ? primaryLinks : guestLinks;
  useMobileTabSwipe(pathname, links, swipe);
  const sectionPath = pathname === "/favorite-ingredients" ? "/shopping" : pathname;
  const initials = account && (`${account.firstName[0] ?? ""}${account.lastName[0] ?? ""}`.toLocaleUpperCase("de-CH")
    || (account.email?.slice(0, 2) ?? "?").toLocaleUpperCase("de-CH"));
  const fullName = account ? [account.firstName, account.lastName].filter(Boolean).join(" ") : "";

  return <div className="nav-controls">
    <div className="navlinks">
      {links.map(({ href, label, icon }) => {
        const current = sectionPath === href || (href !== "/" && sectionPath.startsWith(`${href}/`));
        return <Link key={href} href={href} aria-current={current ? "page" : undefined} className={href === "/" ? "nav-start" : undefined} onClick={event => {
          closeMenu();
          if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && pathname !== href) swipe.remember();
        }}>
          <svg className="nav-tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
          <span>{label}</span>
        </Link>;
      })}
    </div>
    {loaded && (account ? <details ref={menuRef} className="account-menu">
      <summary ref={avatarRef} className="account-avatar" aria-label={`Konto${fullName ? ` von ${fullName}` : ""}`} title={fullName || account.email || "Konto"}>{initials}</summary>
      <div className="account-popover">
        <strong>{fullName || "Dein Konto"}</strong>
        {account.email && <span className="account-email">{account.email}</span>}
        <Link className="account-profile-link" href="/profile" onClick={closeMenu}>Profil bearbeiten</Link>
        <button className="account-logout" onClick={logout}>Abmelden</button>
      </div>
    </details> : <Link className="login-link" href="/login" aria-label="Anmelden">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.6-3.4 3.1-5.2 7-5.2s6.4 1.8 7 5.2"/></svg>
      <span>Anmelden</span>
    </Link>)}
  </div>;
}
