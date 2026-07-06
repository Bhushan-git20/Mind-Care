import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Local Supabase RLS Integration Test
 *
 * Requires a running local Supabase instance (`npx supabase start`) with migrations applied.
 * Run with: `npm run test:integration`
 *
 * Proves against real PostgreSQL + GoTrue + PostgREST that User B cannot read
 * User A's `journal_entries` rows when Row-Level Security is enabled.
 */

const SUPABASE_URL = process.env.SUPABASE_LOCAL_URL ?? "http://127.0.0.1:54321";
// Standard Supabase CLI local development anon key (public demo key)
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_LOCAL_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

function createTestClient(): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

describe("Local Supabase RLS Integration: journal_entries", () => {
  const clientA = createTestClient();
  const clientB = createTestClient();

  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const password = "TestPassword!2026";
  const emailA = `rls-alice-${runId}@example.com`;
  const emailB = `rls-bob-${runId}@example.com`;

  let userAId: string;
  let insertedEntryId: string | null = null;

  beforeAll(async () => {
    // Verify local Supabase is reachable before running assertions
    try {
      const healthRes = await fetch(`${SUPABASE_URL}/rest/v1/`, {
        headers: { apikey: SUPABASE_ANON_KEY },
      });
      if (!healthRes.ok && healthRes.status !== 401) {
        throw new Error(`Unexpected status ${healthRes.status}`);
      }
    } catch (err) {
      throw new Error(
        `Local Supabase is not reachable at ${SUPABASE_URL}. Start it with "npx supabase start" before running integration tests. (${err instanceof Error ? err.message : String(err)})`
      );
    }

    const { data: signUpA, error: errA } = await clientA.auth.signUp({
      email: emailA,
      password,
      options: { data: { full_name: "RLS Alice", role: "student" } },
    });
    if (errA || !signUpA.user || !signUpA.session) {
      throw new Error(`Failed to sign up User A: ${errA?.message ?? "missing session (ensure email confirmations are disabled in local Supabase)"}`);
    }
    userAId = signUpA.user.id;

    const { data: signUpB, error: errB } = await clientB.auth.signUp({
      email: emailB,
      password,
      options: { data: { full_name: "RLS Bob", role: "student" } },
    });
    if (errB || !signUpB.user || !signUpB.session) {
      throw new Error(`Failed to sign up User B: ${errB?.message ?? "missing session"}`);
    }
  });

  afterAll(async () => {
    if (insertedEntryId) {
      await clientA.from("journal_entries").delete().eq("id", insertedEntryId);
    }
    await clientA.auth.signOut();
    await clientB.auth.signOut();
  });

  it("prevents User B from reading User A's journal entries under PostgreSQL RLS", async () => {
    const secretContent = `Private student journal entry ${runId}`;

    // User A inserts their own journal entry
    const { data: inserted, error: insertError } = await clientA
      .from("journal_entries")
      .insert({
        user_id: userAId,
        content: secretContent,
        mood_tags: ["calm"],
      })
      .select("id, user_id, content")
      .single();

    expect(insertError).toBeNull();
    expect(inserted).toBeTruthy();
    expect(inserted?.content).toBe(secretContent);
    insertedEntryId = inserted!.id;

    // User A can read their own journal entry
    const { data: ownRows, error: ownError } = await clientA
      .from("journal_entries")
      .select("id, user_id, content")
      .eq("id", insertedEntryId);

    expect(ownError).toBeNull();
    expect(ownRows).toHaveLength(1);
    expect(ownRows?.[0].content).toBe(secretContent);

    // User B queries journal_entries (both unfiltered and by User A's entry ID)
    const { data: allVisibleToB, error: errAllB } = await clientB
      .from("journal_entries")
      .select("id, user_id, content");

    expect(errAllB).toBeNull();
    expect(allVisibleToB?.some((row) => row.id === insertedEntryId)).toBe(false);

    const { data: targetedToB, error: errTargetedB } = await clientB
      .from("journal_entries")
      .select("id, user_id, content")
      .eq("id", insertedEntryId);

    expect(errTargetedB).toBeNull();
    expect(targetedToB).toEqual([]);
  });
});
