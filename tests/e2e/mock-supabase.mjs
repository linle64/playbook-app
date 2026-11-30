// Minimal in-memory stand-in for the Supabase Auth + PostgREST endpoints and
// the two Gemini endpoints that Playbook calls. Lets the end-to-end tests run without a Supabase project.
// It emulates row level security by scoping every query to the caller's user.
// Not a security boundary and not for production.
//
//   node tests/e2e/mock-supabase.mjs   (listens on MOCK_SUPABASE_PORT, default 54329)

import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const port = Number(process.env.MOCK_SUPABASE_PORT ?? 54329);
// Like Supabase with CAPTCHA on: sign-up (incl. anonymous) and sending codes need a token.
const requireCaptcha = process.env.MOCK_REQUIRE_CAPTCHA === "1";
const captchaCalls = { withToken: 0, rejected: 0 };
const hasCaptcha = (body) => Boolean(body?.gotrue_meta_security?.captcha_token);
const users = new Map(); // access token -> user
const SERVICE_KEY = "mock-service-key"; // what the app sends as the service role
let agentTokens = [];
let entries = [];
const mockEvents = [];
const proWaitlist = new Map();

// --- fake Gemini: bag-of-words embeddings, so overlapping wording = similar ---
const STOP = new Set("a an the my i it is was on in at to of and or for with by then again keeps keep".split(" "));
const DIM = 768;
function fakeEmbed(text) {
  const v = new Array(DIM).fill(0);
  for (const w of text.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/)) {
    if (!w || STOP.has(w)) continue;
    let h = 0;
    for (const c of w) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    v[h % DIM] += 1;
  }
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}
const words = (t) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)));
function matchFor(userId, { query_embedding, query_text, match_count }) {
  const q = query_embedding ? parseVec(query_embedding) : null;
  const qWords = words(query_text ?? "");
  return entries
    .filter((e) => e.user_id === userId)
    .map((e) => {
      const ev = e.problem_embedding ? parseVec(e.problem_embedding) : null;
      const similarity = q && ev ? ev.reduce((s, x, i) => s + x * q[i], 0) : null;
      const text = `${e.problem} ${e.solution ?? ""} ${e.tags.join(" ")}`;
      const keyword_hit = [...words(text)].some((w) => qWords.has(w));
      return { ...e, similarity, keyword_hit, score: (similarity ?? 0) + (keyword_hit ? 0.01 : 0) };
    })
    .filter((r) => r.similarity !== null || r.keyword_hit)
    .sort((a, b) => b.score - a.score)
    .slice(0, match_count ?? 5)
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- strip private columns like the real RPC
    .map(({ problem_embedding, user_id, raw_text, ...r }) => r);
}

// Notes containing "AIFAIL" make the fake split fail, to test the fallback.
function fakeSplit(note) {
  if (note.includes("AIFAIL")) return null;
  const m = note.match(/^(.*?)(?:[.,;]\s*|\s+)(fixed it by|fixed by|solved by|what worked:)\s*(.*)$/is);
  const problem = (m ? m[1] : note.split("\n")[0]).trim();
  const solution = m ? m[3].trim() : null;
  const tags = [...words(problem)].slice(0, 1);
  return { problem, solution, context: null, tags };
}
const parseVec = (v) => (typeof v === "string" ? JSON.parse(v) : v);

const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
function makeSession(user) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const accessToken = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: user.id, role: "authenticated", exp, is_anonymous: true })}.sig`;
  users.set(accessToken, user);
  return { access_token: accessToken, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: randomUUID(), user };
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range", ...headers });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

function pick(row, select) {
  if (!select || select === "*") return row;
  const cols = select.split(",").map((c) => c.trim());
  return Object.fromEntries(cols.map((c) => [c, row[c] ?? null]));
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => resolve(data ? JSON.parse(data) : {}));
  });
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (req.method === "OPTIONS") return send(res, 204);

  const token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
  const user = users.get(token);
  const isService = token === SERVICE_KEY;

  // --- Auth ---
  if (url.pathname === "/__mock/captcha") return send(res, 200, captchaCalls);
  if (url.pathname === "/auth/v1/signup" && req.method === "POST") {
    const body = await readBody(req);
    if (requireCaptcha && !hasCaptcha(body)) {
      captchaCalls.rejected++;
      return send(res, 400, { code: 400, error_code: "captcha_failed", msg: "captcha verification process failed" });
    }
    if (hasCaptcha(body)) captchaCalls.withToken++;
    const now = new Date().toISOString();
    const u = { id: randomUUID(), aud: "authenticated", role: "authenticated", is_anonymous: true, email: "", app_metadata: {}, user_metadata: {}, created_at: now, updated_at: now };
    return send(res, 200, makeSession(u));
  }
  if (url.pathname === "/auth/v1/user" && req.method === "GET") {
    return user ? send(res, 200, user) : send(res, 401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
  }
  if (url.pathname === "/auth/v1/logout") return send(res, 204);

  // Email codes: the mock accepts 123456 for any address.
  if (url.pathname === "/auth/v1/otp" && req.method === "POST") {
    const body = await readBody(req);
    if (requireCaptcha && !hasCaptcha(body)) {
      captchaCalls.rejected++;
      return send(res, 400, { code: 400, error_code: "captcha_failed", msg: "captcha verification process failed" });
    }
    if (hasCaptcha(body)) captchaCalls.withToken++;
    return send(res, 200, {});
  }
  if (url.pathname === "/auth/v1/user" && req.method === "PUT") {
    if (!user) return send(res, 401, { msg: "invalid JWT" });
    const body = await readBody(req);
    if (body.email) user.new_email = body.email;
    return send(res, 200, user);
  }
  if (url.pathname === "/auth/v1/verify" && req.method === "POST") {
    const body = await readBody(req);
    if (body.token !== "123456") return send(res, 403, { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" });
    const now = new Date().toISOString();
    if (body.type === "email_change") {
      // Like Supabase: the code belongs to whoever requested this email change.
      const owner = [...users.values()].find((u) => u.new_email === body.email);
      if (!owner) return send(res, 403, { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" });
      Object.assign(owner, { email: body.email, is_anonymous: false, email_confirmed_at: now, new_email: undefined });
      return send(res, 200, makeSession(owner));
    }
    const existing = [...users.values()].find((u) => u.email === body.email);
    const u = existing ?? { id: randomUUID(), aud: "authenticated", role: "authenticated", is_anonymous: false, email: body.email, email_confirmed_at: now, app_metadata: {}, user_metadata: {}, created_at: now, updated_at: now };
    return send(res, 200, makeSession(u));
  }

  // --- PostgREST: /rest/v1/entries ---
  if (url.pathname === "/rest/v1/entries") {
    if (!user && !isService) return send(res, 200, []);
    const select = url.searchParams.get("select");
    const wantsObject = (req.headers.accept ?? "").includes("vnd.pgrst.object");
    const RESERVED = new Set(["select", "order", "limit", "offset"]);
    const filters = [...url.searchParams.entries()].filter(([k]) => !RESERVED.has(k)).map(([k, v]) => [k, v.replace(/^eq\./, "")]);
    const inList = (v) =>
      v
        .slice(4, -1)
        .match(/"(?:[^"\\]|\\.)*"|[^,]+/g)
        ?.map((x) => (x.startsWith('"') ? x.slice(1, -1).replace(/\\(.)/g, "$1") : x)) ?? [];
    const passes = (e) =>
      filters.every(([k, v]) => (v === "is.null" ? e[k] == null : v.startsWith("in.(") ? inList(v).includes(String(e[k])) : String(e[k]) === v));
    // The service role sees every row (RLS bypassed); the app must filter by user_id itself.
    const mine = () => entries.filter((e) => (isService || e.user_id === user.id) && passes(e));
    const reply = (rows) => {
      const shaped = rows.map((r) => pick(r, select));
      if (!wantsObject) return send(res, req.method === "POST" ? 201 : 200, shaped);
      if (shaped.length !== 1) return send(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${shaped.length} rows` });
      return send(res, req.method === "POST" ? 201 : 200, shaped[0]);
    };

    if (req.method === "GET") {
      const order = url.searchParams.get("order") ?? "created_at.desc";
      const desc = order.endsWith(".desc");
      let rows = mine().sort((a, b) => (desc ? b.created_at.localeCompare(a.created_at) : a.created_at.localeCompare(b.created_at)));
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const limit = Number(url.searchParams.get("limit") ?? 1000);
      rows = rows.slice(offset, offset + limit);
      return reply(rows);
    }
    if (req.method === "POST") {
      const body = await readBody(req);
      const list = Array.isArray(body) ? body : [body];
      if (!isService && list.some((b) => b.user_id && b.user_id !== user.id)) return send(res, 403, { code: "42501", message: "new row violates row-level security policy" });
      if (isService && list.some((b) => !b.user_id)) return send(res, 400, { code: "23502", message: "null value in column user_id" });
      const rows = list.map((b, i) => {
        const now = new Date(Date.now() + i).toISOString();
        return { id: randomUUID(), solution: null, embedding_model: null, problem_embedding: null, context: null, tags: [], ai_status: "manual", source: "app", import_key: null, used_count: 0, last_used_at: null, created_at: now, ...b, user_id: isService ? b.user_id : user.id, updated_at: now };
      });
      const clash = rows.find((r) => r.import_key && entries.some((e) => e.user_id === r.user_id && e.import_key === r.import_key));
      if (clash) return send(res, 409, { code: "23505", message: "duplicate key value violates unique constraint entries_user_import_key_idx" });
      entries.push(...rows);
      return reply(rows);
    }
    if (req.method === "PATCH") {
      const body = await readBody(req);
      const rows = mine();
      for (const r of rows) Object.assign(r, body, { user_id: r.user_id, updated_at: new Date().toISOString() });
      return reply(rows);
    }
    if (req.method === "DELETE") {
      const ids = new Set(mine().map((r) => r.id));
      entries = entries.filter((e) => !ids.has(e.id));
      return send(res, 204);
    }
  }

  if (url.pathname === "/__mock/events") return send(res, 200, mockEvents);
  if (["/rest/v1/rpc/track_event", "/rest/v1/rpc/track_visit", "/rest/v1/rpc/track_entry_milestones"].includes(url.pathname) && req.method === "POST") {
    const body = await readBody(req);
    if (!user) return send(res, 200, false);
    const name = url.pathname.endsWith("track_event") ? body.event_name : url.pathname.split("/").pop();
    // Store exactly what the app sent, so tests can check no entry text leaks in.
    mockEvents.push({ name, body });
    return send(res, 200, true);
  }
  if (url.pathname === "/rest/v1/pro_waitlist" && req.method === "POST") {
    if (!user) return send(res, 401, { message: "unauthorized" });
    // Like the real grants: users have INSERT only, so ON CONFLICT (upsert) is refused.
    if (url.searchParams.has("on_conflict") || /resolution=/.test(req.headers.prefer ?? "")) {
      return send(res, 403, { code: "42501", message: "permission denied for table pro_waitlist" });
    }
    const body = await readBody(req);
    if (proWaitlist.has(body.email)) return send(res, 409, { code: "23505", message: "duplicate key value violates unique constraint" });
    proWaitlist.set(body.email, user.id);
    return send(res, 201);
  }
  if (url.pathname === "/rest/v1/rpc/consume_rate_limit" && req.method === "POST") {
    await readBody(req);
    return send(res, 200, Boolean(user));
  }
  if (url.pathname === "/rest/v1/rpc/mark_used" && req.method === "POST") {
    if (!user) return send(res, 401, { message: "unauthorized" });
    const { target_id } = await readBody(req);
    const row = entries.find((e) => e.id === target_id && e.user_id === user.id);
    if (!row) return send(res, 200, []);
    row.used_count += 1;
    row.last_used_at = new Date().toISOString();
    user.total_uses = (user.total_uses ?? 0) + 1;
    return send(res, 200, [{ used_count: row.used_count, last_used_at: row.last_used_at, total_uses: user.total_uses }]);
  }
  if (url.pathname === "/rest/v1/agent_tokens") {
    if (!user) return send(res, 401, { message: "unauthorized" });
    const own = agentTokens.filter((t) => t.user_id === user.id);
    const revokedFilter = url.searchParams.get("revoked_at");
    const view = revokedFilter === "is.null" ? own.filter((t) => !t.revoked_at) : own;
    const strip = ({ token_hash, user_id, ...t }) => (void token_hash, void user_id, t);
    if (req.method === "HEAD") {
      res.writeHead(200, { "content-range": `*/${view.length}`, "access-control-expose-headers": "content-range" });
      return res.end();
    }
    if (req.method === "GET") return send(res, 200, view.map(strip));
    if (req.method === "POST") {
      const body = await readBody(req);
      const row = { id: randomUUID(), created_at: new Date().toISOString(), last_used_at: null, revoked_at: null, ...body, user_id: user.id };
      agentTokens.push(row);
      return send(res, 201, (req.headers.accept ?? "").includes("vnd.pgrst.object") ? strip(row) : [strip(row)]);
    }
    if (req.method === "PATCH") {
      const body = await readBody(req);
      const id = url.searchParams.get("id")?.replace(/^eq\./, "");
      for (const t of own) if (t.id === id && !t.revoked_at) t.revoked_at = body.revoked_at;
      return send(res, 204);
    }
  }
  if (url.pathname === "/rest/v1/rpc/agent_resolve_token" && req.method === "POST") {
    if (!isService) return send(res, 403, { code: "42501", message: "permission denied" });
    const { p_hash } = await readBody(req);
    const t = agentTokens.find((x) => x.token_hash === p_hash && !x.revoked_at);
    if (!t) return send(res, 200, []);
    t.last_used_at = new Date().toISOString();
    return send(res, 200, [{ user_id: t.user_id, token_id: t.id }]);
  }
  if (url.pathname === "/rest/v1/rpc/consume_rate_limit_for" && req.method === "POST") {
    if (!isService) return send(res, 403, { code: "42501", message: "permission denied" });
    await readBody(req);
    return send(res, 200, true);
  }
  if (url.pathname === "/rest/v1/rpc/mark_used_for" && req.method === "POST") {
    if (!isService) return send(res, 403, { code: "42501", message: "permission denied" });
    const { p_user, target_id } = await readBody(req);
    const row = entries.find((e) => e.id === target_id && e.user_id === p_user);
    if (!row) return send(res, 200, []);
    row.used_count += 1;
    row.last_used_at = new Date().toISOString();
    return send(res, 200, [{ used_count: row.used_count, last_used_at: row.last_used_at }]);
  }
  if (url.pathname === "/rest/v1/rpc/match_entries_for" && req.method === "POST") {
    if (!isService) return send(res, 403, { code: "42501", message: "permission denied" });
    const body = await readBody(req);
    return send(res, 200, matchFor(body.p_user, body));
  }
  if (url.pathname === "/rest/v1/rpc/match_entries" && req.method === "POST") {
    if (!user) return send(res, 401, { message: "unauthorized" });
    return send(res, 200, matchFor(user.id, await readBody(req)));
  }

  // --- fake Gemini (GEMINI_BASE_URL points here) ---
  const gemini = url.pathname.match(/^\/v1beta\/models\/([^:]+):(embedContent|generateContent)$/);
  if (gemini && req.method === "POST") {
    const body = await readBody(req);
    if (gemini[2] === "embedContent") return send(res, 200, { embedding: { values: fakeEmbed(body.content.parts[0].text) } });
    const prompt = body.contents[0].parts[0].text;
    if (body.systemInstruction?.parts?.[0]?.text?.includes("exported from another notes app")) {
      // Fake classifier: a note is a fix unless it looks like a list or a journal.
      const notes = JSON.parse(prompt);
      const items = notes.map((n) => {
        const isFix = !/grocer|shopping|journal|ideas/i.test(n.title);
        return { i: n.i, is_fix: isFix, problem: isFix ? n.title : "", solution: isFix ? n.body : null, context: null, tags: isFix ? [n.title.split(" ")[0].toLowerCase()] : [] };
      });
      return send(res, 200, { candidates: [{ content: { parts: [{ text: JSON.stringify({ items }) }] } }] });
    }
    if (body.systemInstruction?.parts?.[0]?.text?.includes("several problems")) {
      const items = prompt.split(/\n+/).map((l) => l.trim()).filter(Boolean).map(fakeSplit).filter(Boolean);
      return send(res, 200, { candidates: [{ content: { parts: [{ text: JSON.stringify({ items }) }] } }] });
    }
    const note = prompt.slice(prompt.indexOf("Note:\n") + 6);
    const split = fakeSplit(note);
    if (!split) return send(res, 503, { error: { message: "fake outage" } });
    await new Promise((r) => setTimeout(r, 300)); // let the UI show "Organizing…"
    return send(res, 200, { candidates: [{ content: { parts: [{ text: JSON.stringify(split) }] } }] });
  }

  send(res, 404, { message: `mock-supabase: no route for ${req.method} ${url.pathname}` });
}).listen(port, () => console.log(`mock-supabase listening on http://127.0.0.1:${port}`));
