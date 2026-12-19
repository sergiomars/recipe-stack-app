import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadWithVerifiedUser } from "../lib/parallel-user-read";

test("an account-scoped read can start while authoritative verification is held", async () => {
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  let readStarted!: (id: string) => void;
  const started = new Promise<string>(resolve => { readStarted = resolve; });
  const client = { auth: {
    getSession: async () => ({ data: { session: { user: { id: "first" }, access_token: "test" } } }),
    getUser: async () => { await hold; return { data: { user: { id: "first" } }, error: null }; },
  } } as unknown as SupabaseClient;
  const result = loadWithVerifiedUser(client, id => { readStarted(id); return "rows"; });
  assert.equal(await started, "first");
  release();
  assert.deepEqual(await result, { user: { id: "first" }, prefetched: "rows" });
});

test("a different verified account does not receive prefetched results", async () => {
  const client = { auth: {
    getSession: async () => ({ data: { session: { user: { id: "first" }, access_token: "test" } } }),
    getUser: async () => ({ data: { user: { id: "next" } }, error: null }),
  } } as unknown as SupabaseClient;
  const result = await loadWithVerifiedUser(client, () => "other account's rows");
  assert.deepEqual(result, { user: { id: "next" }, prefetched: null });
});

test("missing or rejected sessions do not deliver prefetched results", async () => {
  for (const session of [null, { user: { id: "first" }, access_token: "test" }]) {
    const client = { auth: {
      getSession: async () => ({ data: { session } }),
      getUser: async () => ({ data: { user: null }, error: new Error("not signed in") }),
    } } as unknown as SupabaseClient;
    let reads = 0;
    assert.deepEqual(await loadWithVerifiedUser(client, () => ++reads), { user: null, prefetched: null });
    assert.equal(reads, session ? 1 : 0);
  }
});

test("a browser account change during verification discards the earlier account's data", async () => {
  let readSession = 0;
  const client = { auth: {
    getSession: async () => ({ data: { session: {
      user: { id: readSession++ === 0 ? "first" : "next" }, access_token: "test",
    } } }),
    getUser: async (snapshot?: string) => ({ data: { user: { id: snapshot ? "first" : "next" } }, error: null }),
  } } as unknown as SupabaseClient;
  assert.deepEqual(await loadWithVerifiedUser(client, () => "old rows", true),
    { user: { id: "next" }, prefetched: null });
});
