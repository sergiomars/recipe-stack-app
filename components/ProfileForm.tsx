"use client";

import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { showToast } from "@/lib/toast";

export default function ProfileForm() {
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    supabase.auth.getUser().then(({ data, error }) => {
      if (error || !data.user) return;
      setEmail(data.user.email ?? "");
      setFirstName(typeof data.user.user_metadata.first_name === "string" ? data.user.user_metadata.first_name : "");
      setLastName(typeof data.user.user_metadata.last_name === "string" ? data.user.user_metadata.last_name : "");
    });
  }, [supabase]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    const { error } = await supabase.auth.updateUser({ data: { first_name: firstName.trim(), last_name: lastName.trim() } });
    if (error) showToast(`Profil konnte nicht gespeichert werden: ${error.message}`, "error");
    else showToast("Name gespeichert.");
    setSavingProfile(false);
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast("Die Passwörter stimmen nicht überein.", "error");
      return;
    }
    setSavingPassword(true);
    const { error: verificationError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
    if (verificationError) {
      showToast("Das aktuelle Passwort stimmt nicht.", "error");
      setSavingPassword(false);
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) showToast(`Passwort konnte nicht geändert werden: ${error.message}`, "error");
    else {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      showToast("Passwort geändert.");
    }
    setSavingPassword(false);
  }

  return <main className="container profile-page">
    <span className="badge">Dein Konto</span>
    <h1>Profil bearbeiten</h1>
    <p className="muted">Passe deinen Namen und dein Passwort an.</p>
    <div className="profile-forms">
      <section className="card">
        <h2>Persönliche Angaben</h2>
        <form className="form" onSubmit={saveProfile}>
          <label htmlFor="profile-email">E-Mail</label>
          <input id="profile-email" type="email" value={email} readOnly />
          <div className="name-fields">
            <div><label htmlFor="profile-first-name">Vorname</label><input id="profile-first-name" autoComplete="given-name" required value={firstName} onChange={event => setFirstName(event.target.value)} /></div>
            <div><label htmlFor="profile-last-name">Nachname</label><input id="profile-last-name" autoComplete="family-name" required value={lastName} onChange={event => setLastName(event.target.value)} /></div>
          </div>
          <div className="space" />
          <button className="btn" disabled={savingProfile}>{savingProfile ? "Speichere…" : "Name speichern"}</button>
        </form>
      </section>
      <section className="card">
        <h2>Passwort ändern</h2>
        <form className="form" onSubmit={changePassword}>
          <label htmlFor="current-password">Aktuelles Passwort</label>
          <input id="current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} />
          <label htmlFor="new-password">Neues Passwort</label>
          <input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={event => setNewPassword(event.target.value)} />
          <label htmlFor="confirm-password">Neues Passwort bestätigen</label>
          <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} />
          <div className="space" />
          <button className="btn" disabled={savingPassword}>{savingPassword ? "Ändere Passwort…" : "Passwort ändern"}</button>
        </form>
      </section>
    </div>
  </main>;
}
