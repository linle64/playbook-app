import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getServerSupabase } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";

/** G2 numbers for the admin dashboard. Checked here as well as in the proxy. */
export async function GET() {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isAdmin(user)) return new NextResponse("Not found", { status: 404 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "not configured" }, { status: 503 });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const [{ data, error }, sources] = await Promise.all([admin.rpc("admin_stats"), admin.rpc("admin_source_counts")]);
  if (error) return NextResponse.json({ error: "query failed", code: error.code }, { status: 500 });
  // Agent and import entries are shown on the side; the G2 gates count app entries only.
  return NextResponse.json({ ...data, sources: sources.data ?? null }, { headers: { "cache-control": "no-store" } });
}
