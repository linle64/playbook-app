"use server";

import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { displayPrefix, generateToken, hashToken } from "@/lib/agent/tokens";
import type { ActionResult } from "./entries";
import { getServerCopy } from "@/lib/i18n/server";

export type AgentToken = {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

const MAX_ACTIVE_TOKENS = 5;

async function authed() {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { supabase, user } : null;
}

export async function listAgentTokens(): Promise<ActionResult<AgentToken[]>> {
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { data, error } = await ctx.supabase
    .from("agent_tokens")
    .select("id, name, prefix, created_at, last_used_at, revoked_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return { ok: false, error: "failed" };
  return { ok: true, data: data as AgentToken[] };
}

/**
 * Creates a token and returns it in full. This is the only time the full
 * token exists outside the user's agent: only its hash is stored.
 * Anonymous accounts can't create tokens (the token would outlive a cleared browser).
 */
export async function createAgentToken(name: string): Promise<ActionResult<{ token: string; record: AgentToken }>> {
  const copy = await getServerCopy();
  const parsed = z.string().trim().min(1).max(60).safeParse(name);
  if (!parsed.success) return { ok: false, error: "invalid", message: copy.agent.nameRequired };
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "unauthorized" };
  if (ctx.user.is_anonymous || !ctx.user.email) {
    return { ok: false, error: "invalid", message: copy.agent.needEmail };
  }

  const { count } = await ctx.supabase
    .from("agent_tokens")
    .select("id", { count: "exact", head: true })
    .is("revoked_at", null);
  if ((count ?? 0) >= MAX_ACTIVE_TOKENS) {
    return { ok: false, error: "invalid", message: copy.agent.tooMany(MAX_ACTIVE_TOKENS) };
  }

  const token = generateToken();
  const { data, error } = await ctx.supabase
    .from("agent_tokens")
    .insert({ user_id: ctx.user.id, name: parsed.data, token_hash: hashToken(token), prefix: displayPrefix(token) })
    .select("id, name, prefix, created_at, last_used_at, revoked_at")
    .single();
  if (error) return { ok: false, error: "failed" };
  return { ok: true, data: { token, record: data as AgentToken } };
}

export async function revokeAgentToken(id: string): Promise<ActionResult<null>> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { error } = await ctx.supabase
    .from("agent_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", parsed.data)
    .is("revoked_at", null);
  if (error) return { ok: false, error: "failed" };
  return { ok: true, data: null };
}
