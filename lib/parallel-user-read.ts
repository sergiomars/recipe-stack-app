import type { SupabaseClient } from "@supabase/supabase-js";

// Session storage supplies only a hint. Keep the database's RLS in force and
// never pass prefetched data to the UI unless Auth verifies the same account.
export async function loadWithVerifiedUser<T>(
  client: SupabaseClient,
  startRead: (userId: string) => T,
  sessionCanChange = false,
) {
  const { data: { session } } = await client.auth.getSession();
  if (session?.user?.id && session.access_token) {
    const account = session.user.id;
    // Use this snapshot for the authoritative request so it need not hold
    // the session lock while the existing RLS-scoped reads start.
    const verification = client.auth.getUser(session.access_token);
    const prefetched = startRead(account);
    const { data: { user }, error } = await verification;
    if (!error && user?.id === account) {
      if (!sessionCanChange) return { user, prefetched };
      // A browser sign-out or account switch can race the remote check.
      const current = await client.auth.getSession();
      if (current.data.session?.user?.id === account) return { user, prefetched };
    }
  }
  // Preserve normal refresh, sign-out and redirect behavior on a stale session.
  const { data: { user }, error } = await client.auth.getUser();
  return { user: error ? null : user, prefetched: null };
}
