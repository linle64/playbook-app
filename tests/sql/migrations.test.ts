/**
 * Applies every migration in supabase/migrations, in order, to an in-process
 * Postgres (PGlite) with small stand-ins for Supabase's auth and pg_cron, then
 * exercises the search functions. Catches SQL mistakes before they reach Supabase.
 */
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readdirSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

const SUPABASE_STUBS = `
  create role anon; create role authenticated; create role service_role;
  create schema extensions;
  create schema auth;
  create table auth.users (id uuid primary key, email text, created_at timestamptz not null default now(), is_anonymous boolean default false);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create schema cron;
  create table cron.job (jobid serial, jobname text, schedule text, command text);
  create function cron.schedule(name text, sched text, cmd text) returns bigint language sql as $$ insert into cron.job (jobname, schedule, command) values (name, sched, cmd) returning jobid $$;
  create function cron.unschedule(name text) returns boolean language sql as $$ delete from cron.job where jobname = name returning true $$;
`;

const ALICE = "00000000-0000-0000-0000-00000000000a";
const BOB = "00000000-0000-0000-0000-00000000000b";
let db: PGlite;

const as = async (uid: string | null, sql: string, params: unknown[] = []) => {
  await db.exec(`select set_config('test.uid', '${uid ?? ""}', false)`);
  return (await db.query(sql, params)).rows as Record<string, unknown>[];
};

beforeAll(async () => {
  db = new PGlite({ extensions: { vector, pgcrypto } });
  await db.exec(SUPABASE_STUBS);
  // Supabase installs these in the extensions schema; migrations reference extensions.vector / extensions.digest.
  await db.exec("create extension if not exists vector with schema extensions; create extension if not exists pgcrypto with schema extensions;");
  const files = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    const sql = readFileSync(`supabase/migrations/${f}`, "utf8")
      // pg_cron/pg_net and pgcrypto are provided by the stubs above.
      .replace(/create extension if not exists (vector|pgcrypto) with schema extensions;/g, "");
    try {
      await db.exec(sql);
    } catch (e) {
      throw new Error(`${f}: ${(e as Error).message}`);
    }
  }
  await db.exec(`insert into auth.users (id, email) values ('${ALICE}', 'a@example.com'), ('${BOB}', 'b@example.com')`);
}, 60_000);

describe("migrations", () => {
  it("all apply cleanly, in order", async () => {
    const cols = (await db.query(`select column_name from information_schema.columns where table_name = 'entries'`)).rows.map((r) => (r as { column_name: string }).column_name);
    expect(cols).toEqual(expect.arrayContaining(["fts", "problem_embedding", "source", "import_key"]));
  });

  it("keyword search finds Chinese and Japanese entries, and stays per-user", async () => {
    const insert = `insert into public.entries (user_id, raw_text, problem, solution, tags) values ($1, $2, $2, $3, $4)`;
    await as(ALICE, insert, [ALICE, "电暖器一开就跳闸", "先检查断路器，和电热水壶同时用会跳", ["家电"]]);
    await as(ALICE, insert, [ALICE, "洗濯機がE21エラーで止まる", "前面下の排水フィルターを掃除して再起動", ["洗濯機"]]);
    await as(ALICE, insert, [ALICE, "Docker container exits with code 137", "Raise Docker Desktop memory to 8GB", ["docker"]]);
    await as(BOB, insert, [BOB, "电暖器跳闸（Bob 的）", "Bob 的解法", []]);

    const search = (uid: string, q: string) => as(uid, `select problem, keyword_hit from public.match_entries_for($1, null, $2, 5)`, [uid, q]);
    expect((await search(ALICE, "暖器又跳闸了")).map((r) => r.problem)).toEqual(["电暖器一开就跳闸"]);
    expect((await search(ALICE, "フィルター掃除")).map((r) => r.problem)).toEqual(["洗濯機がE21エラーで止まる"]);
    expect((await search(ALICE, "container exit 137")).map((r) => r.problem)).toEqual(["Docker container exits with code 137"]);
    expect(await search(ALICE, "完全无关的句子")).toEqual([]);
    expect((await search(BOB, "电暖器跳闸")).map((r) => r.problem)).toEqual(["电暖器跳闸（Bob 的）"]);
  });

  it("semantic + keyword fusion returns double precision scores (no type mismatch)", async () => {
    const v = `[${Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0)).join(",")}]`;
    await as(ALICE, `update public.entries set problem_embedding = $1::extensions.vector where problem like '电暖器%'`, [v]);
    const rows = await as(ALICE, `select problem, similarity, score from public.match_entries($1::extensions.vector, $2, 5)`, [v, "跳闸"]);
    expect(rows[0].problem).toBe("电暖器一开就跳闸");
    expect(typeof rows[0].similarity).toBe("number");
    expect(typeof rows[0].score).toBe("number");
  });

  it("reminder tables accept only supported locales", async () => {
    await as(ALICE, `insert into public.email_reminders (user_id, locale) values ($1, 'ja')`, [ALICE]);
    await expect(as(BOB, `insert into public.email_reminders (user_id, locale) values ($1, 'fr')`, [BOB])).rejects.toThrow();
  });
});
