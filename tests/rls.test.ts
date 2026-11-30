/**
 * Data isolation test against a real Supabase project (acceptance criterion 5).
 * Uses only the public key, exactly like a browser would, so it proves that
 * row level security, not application code, keeps users apart.
 *
 * The two test users are created with the admin API (service role) and
 * signed in through a one-time token, because the project has CAPTCHA on
 * for normal sign-ins. No email is sent; both users are deleted afterwards.
 *
 * Runs when NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and
 * SUPABASE_SERVICE_ROLE_KEY are set. Otherwise it is skipped.
 *   npm run test:rls
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const newClient = () => createClient(url!, key!, options);
const createdIds: string[] = [];

/** A signed-in client for a fresh throwaway user, without CAPTCHA and without sending mail. */
async function testUser(): Promise<{ client: SupabaseClient; id: string }> {
  const admin = createClient(url!, serviceKey!, options);
  const email = `rls-test-${crypto.randomUUID()}@example.invalid`;
  const { data: created, error: createError } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (createError) throw createError;
  createdIds.push(created.user.id);
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (linkError) throw linkError;
  const client = newClient();
  const { error } = await client.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: "magiclink" });
  if (error) throw error;
  return { client, id: created.user.id };
}

describe.skipIf(!url || !key || !serviceKey)("row level security on entries", () => {
  let alice: SupabaseClient;
  let bob: SupabaseClient;
  let aliceId: string;
  let aliceEntryId: string;

  beforeAll(async () => {
    const a = await testUser();
    const b = await testUser();
    alice = a.client;
    bob = b.client;
    aliceId = a.id;

    const { data, error } = await alice
      .from("entries")
      .insert({ raw_text: "secret", problem: "alice's secret problem", solution: "alice's fix" })
      .select("id, user_id")
      .single();
    if (error) throw error;
    expect(data.user_id).toBe(aliceId); // user_id defaults to auth.uid()
    aliceEntryId = data.id;
  });

  afterAll(async () => {
    // Deleting the users cascades to their entries.
    const admin = createClient(url!, serviceKey!, options);
    for (const id of createdIds) await admin.auth.admin.deleteUser(id);
  });

  it("the owner can read their entry", async () => {
    const { data } = await alice.from("entries").select("id").eq("id", aliceEntryId);
    expect(data).toHaveLength(1);
  });

  it("another user cannot read it", async () => {
    const { data, error } = await bob.from("entries").select("id").eq("id", aliceEntryId);
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  });

  it("another user cannot update it", async () => {
    const { data } = await bob.from("entries").update({ problem: "hacked" }).eq("id", aliceEntryId).select("id");
    expect(data ?? []).toHaveLength(0);
    const { data: check } = await alice.from("entries").select("problem").eq("id", aliceEntryId).single();
    expect(check?.problem).toBe("alice's secret problem");
  });

  it("another user cannot delete it", async () => {
    await bob.from("entries").delete().eq("id", aliceEntryId);
    const { data } = await alice.from("entries").select("id").eq("id", aliceEntryId);
    expect(data).toHaveLength(1);
  });

  it("another user cannot insert a row owned by someone else", async () => {
    const { error } = await bob.from("entries").insert({ raw_text: "x", problem: "x", user_id: aliceId });
    expect(error).not.toBeNull();
  });

  it("a request without a session cannot read anything", async () => {
    const { data } = await newClient().from("entries").select("id").limit(1);
    expect(data ?? []).toHaveLength(0);
  });
});
