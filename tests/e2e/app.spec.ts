import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { readFileSync as readFileSyncNode } from "node:fs";
import { strToU8, unzipSync, zipSync } from "fflate";

const list = (page: Page) => page.getByRole("list", { name: "Your playbook" });
/** Step 1 box of the add flow (also where old fixes surface while typing). */
const note = (page: Page) => page.getByLabel("What's the problem?");

/** Home → "Add a fix" card. */
async function openAdd(page: Page) {
  // On History, "Add a fix" is an icon button; on Home it's the big card (click its text).
  const searchBox = page.getByRole("searchbox", { name: "Search your fixes" });
  if (await searchBox.isVisible().catch(() => false)) await page.getByRole("button", { name: "Add a fix" }).click();
  else await page.getByText(/^(Add a fix|Continue your draft)$/).click();
  await expect(note(page)).toBeVisible();
}

/**
 * Saves through the three cards. `text` keeps the old "<problem>, fixed it by <fix>"
 * shape so tests read naturally; it is split here into the two cards.
 */
async function addNote(page: Page, text: string, expectProblem: string) {
  const m = text.match(/^(.*?)(?:,\s*)?(?:fixed it by|what worked was)\s+([\s\S]*)$/i);
  const problem = (m ? m[1] : text).trim();
  const solution = m ? m[2].trim() : "";
  await openAdd(page);
  await note(page).fill(problem);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("What fixed it?").fill(solution);
  await page.getByRole("button", { name: solution ? "Next" : "Skip", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(list(page).getByText(expectProblem, { exact: true })).toBeVisible();
  await expect(list(page).getByText("Organizing…")).toHaveCount(0);
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Counts navigator.vibrate calls, the haptic tap on Android-style browsers. */
async function countVibrations(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __vibrations: number };
    w.__vibrations = 0;
    navigator.vibrate = () => {
      w.__vibrations += 1;
      return true;
    };
  });
  return () => page.evaluate(() => (window as unknown as { __vibrations: number }).__vibrations);
}
test.beforeEach(async ({ page }) => {
  page.on("dialog", () => {
    throw new Error("No dialog should ever block the user");
  });
});

test("a new visitor saves a first note without signing up, and AI splits it", async ({ page }) => {
  const vibrations = await countVibrations(page);
  const started = Date.now();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What did you just figure out?" })).toBeVisible();
  await expect(page.getByText("Nothing here yet.")).toBeVisible();

  await addNote(page, "Laptop wifi drops at the cafe, fixed it by switching to the 5GHz network", "Laptop wifi drops at the cafe");
  expect(Date.now() - started).toBeLessThan(30_000);

  await list(page).getByText("Laptop wifi drops at the cafe", { exact: true }).click();
  await expect(list(page).getByText("switching to the 5GHz network")).toBeVisible();
  await expect(page.getByText("1 entry")).toBeVisible();
  // No haptics in English during the G2 window.
  expect(await vibrations()).toBe(0);
  await expectNoHorizontalScroll(page);
});

test("describing a problem you solved before shows the old fix while typing", async ({ page }) => {
  await page.goto("/");
  await addNote(page, "Kitchen sink drains slowly, fixed it by pouring baking soda then vinegar", "Kitchen sink drains slowly");
  await addNote(page, "Toddler refuses afternoon nap, fixed it by darkening the room", "Toddler refuses afternoon nap");
  // Card 1 of a new fix: typing a similar problem brings the old fix back, no save needed.
  await openAdd(page);
  await note(page).fill("kitchen sink drains slowly again");
  await expect(page.getByText("You've solved this before")).toBeVisible();
  await expect(page.getByText("pouring baking soda then vinegar").first()).toBeVisible();
  // An unrelated problem shows nothing.
  await note(page).fill("passport renewal paperwork question");
  await expect(page.getByText("You've solved this before")).toBeHidden();
  await expectNoHorizontalScroll(page);
});

test("the user's own problem and fix are kept exactly, even when the AI fails", async ({ page }) => {
  await page.goto("/");
  await addNote(page, "AIFAIL printer offline, fixed it by removed it and added it back by IP", "AIFAIL printer offline");
  await list(page).getByText("AIFAIL printer offline", { exact: true }).click();
  await expect(list(page).getByText("removed it and added it back by IP")).toBeVisible();
  await expect(page.getByText(/Saved as written/)).toBeVisible();
});

test("undo right after saving removes the entry", async ({ page }) => {
  await page.goto("/");
  await addNote(page, "Dishwasher smells, fixed it by cleaning the filter", "Dishwasher smells");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Nothing here yet.", { exact: false })).toBeVisible();
});

test("a half-written fix survives a reload and reopens where it was", async ({ page }) => {
  await page.goto("/");
  await openAdd(page);
  await note(page).fill("Car won't start in the cold");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("What fixed it?").fill("Battery terminals were corroded");
  await page.reload();
  // Back on card 2 with both answers kept.
  await expect(page.getByLabel("What fixed it?")).toHaveValue("Battery terminals were corroded");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(note(page)).toHaveValue("Car won't start in the cold");
});

test("tag filter, inline edit, delete and undo delete", async ({ page }) => {
  await page.goto("/");
  await addNote(page, "Toddler won't nap, fixed it by using white noise", "Toddler won't nap");
  await addNote(page, "Sink drains slowly, fixed it by using baking soda", "Sink drains slowly");
  await addNote(page, "Router password lost, fixed it by holding reset for 10 seconds", "Router password lost");
  await expect(page.getByText("3 entries")).toBeVisible();

  // The fake AI tags each note with the first word of its problem.
  const filters = page.getByRole("group", { name: "Filter by tag" });
  await filters.getByRole("button", { name: "sink" }).click();
  await expect(page.getByText("1 entry")).toBeVisible();
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(page.getByText("3 entries")).toBeVisible();

  // Expand and edit in place
  await list(page).getByText("Sink drains slowly", { exact: true }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await list(page).getByLabel("What fixed it").fill("Boiling water, then a drain snake");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(list(page).getByText("Boiling water, then a drain snake")).toBeVisible();

  // Delete, then undo
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(list(page).getByText("Sink drains slowly", { exact: true })).toBeHidden();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(list(page).getByText("Sink drains slowly", { exact: true })).toBeVisible();
  await expect(page.getByText("3 entries")).toBeVisible();

  // After 3 entries an anonymous user is offered to keep them, without a modal.
  await expect(page.getByText("Keep these safe")).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("export downloads every entry as JSON, including the original text", async ({ page }) => {
  await page.goto("/");
  await addNote(page, "Printer offline, fixed it by re-adding it", "Printer offline");
  await page.getByRole("button", { name: "Account" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    // A popover menu on desktop, a bottom sheet on touch screens: match by text.
    page.getByText("Export as JSON", { exact: true }).click(),
  ]);
  const file = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(file.app).toBe("playbook");
  expect(file.entries).toHaveLength(1);
  expect(file.entries[0].problem).toBe("Printer offline");
  expect(file.entries[0].raw_text).toBe("Printer offline\n\nre-adding it");
  expect(file.entries[0]).not.toHaveProperty("user_id");
  expect(file.entries[0]).not.toHaveProperty("problem_embedding");
});

test("login page fits a 375px screen and warns anonymous users", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText(/hides the entries you made without an account/)).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("'Used it again' from the match card counts the use and celebrates the first one", async ({ page }) => {
  await page.goto("/");
  await addNote(page, "Kitchen sink drains slowly, fixed it by pouring baking soda then vinegar", "Kitchen sink drains slowly");
  await openAdd(page);
  await note(page).fill("kitchen sink drains slowly again");
  await expect(page.getByText("You've solved this before")).toBeVisible();
  await page.getByRole("button", { name: "Used it again" }).first().click();
  // Toast text also lives in a screen-reader live region, hence .first().
  await expect(page.getByText("That's one problem you didn't have to solve twice.").first()).toBeVisible();

  // Second use, from the entry itself (using an old fix ends the add flow and returns home).
  await page.getByText("History", { exact: true }).click();
  await list(page).getByText("Kitchen sink drains slowly", { exact: true }).click();
  await list(page).getByRole("button", { name: "Used it again" }).click();
  await expect(page.getByText("Nice. That fix has saved you 2 times.").first()).toBeVisible();
  await expect(list(page).getByText("Used 2×")).toBeVisible();
  // The short count in the row rolls to the new number; the old one leaves.
  await expect(list(page).getByText("2×", { exact: true })).toBeVisible();
  await expect(list(page).getByText("1×", { exact: true })).toHaveCount(0);
});

test("look follows the phone by default; Night sticks across reloads; Auto goes back to the phone", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  // No saved choice: no data-theme, one theme-color per scheme, and the dark tokens apply.
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /./);
  await expect(page.locator('meta[name="theme-color"][media="(prefers-color-scheme: dark)"]')).toHaveAttribute("content", "#181a2a");
  await expect(page.locator('meta[name="theme-color"][media="(prefers-color-scheme: light)"]')).toHaveAttribute("content", "#ffffff");
  const bodyColor = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await bodyColor()).toBe("rgb(24, 26, 42)");
  await page.emulateMedia({ colorScheme: "light" });
  expect(await bodyColor()).toBe("rgb(255, 255, 255)");

  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("Look", { exact: true }).click();
  await page.getByText("Night", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  // The server paints the saved mode on the first frame, before any script runs.
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#181a2a");

  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("Look", { exact: true }).click();
  await page.getByText("Auto", { exact: true }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /./);
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /./);
  expect(await bodyColor()).toBe("rgb(255, 255, 255)");
  await expectNoHorizontalScroll(page);
});

test("a menu tool opens as its own screen and Cancel brings home back", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Add a fix" })).toBeVisible();
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("Import from Mem", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Import from Mem" })).toBeVisible();
  // Home is gone while the tool is open, not pushed down below it.
  await expect(page.getByRole("button", { name: "Add a fix" })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("button", { name: "Add a fix" })).toBeVisible();
});

test("brain dump: offered on an empty playbook, split, untick one, save the rest", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add several fixes at once" }).click();
  await page.getByLabel("Things you've figured out").fill(
    [
      "Sink drains slowly, fixed it by using baking soda",
      "Toddler won't nap, fixed it by using white noise",
      "Printer offline, fixed it by re-adding it by IP",
    ].join("\n"),
  );
  await page.getByRole("button", { name: "Split them up" }).click();
  await expect(page.getByText("Found 3 things. Untick any you don't want.")).toBeVisible();
  await page.getByLabel("Toddler won't nap").uncheck();
  await page.getByRole("button", { name: "Save 2 entries" }).click();
  await expect(page.getByText("Saved 2 entries").first()).toBeVisible();
  await expect(page.getByText("2 entries", { exact: true })).toBeVisible();
  await expect(list(page).getByText("Sink drains slowly", { exact: true })).toBeVisible();
  await expect(list(page).getByText("Toddler won't nap")).toHaveCount(0);
  // Brain-dumped entries get embedded too, so they show up while typing.
  await openAdd(page);
  await note(page).fill("printer offline again today");
  await expect(page.getByText("You've solved this before")).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("the reminder panel: iPhone tab is told to install first, desktop gets the switch", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("Weekly reminder", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Weekly reminder" })).toBeVisible();
  if (info.project.name === "mobile-375") {
    // Emulates Safari on iPhone in a normal tab: web push needs the Home Screen app.
    await expect(page.getByText(/add Playbook to your Home Screen first/)).toBeVisible();
  } else {
    await expect(page.getByText("Remind me every week")).toBeVisible();
    await expect(page.getByLabel("Day").first()).toBeVisible();
  }
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("heading", { name: "Weekly reminder" })).toBeHidden();
});

test("the reminder sender refuses calls without the cron secret", async ({ request }) => {
  expect((await request.post("/api/cron/weekly")).status()).toBe(401);
  expect((await request.post("/api/cron/weekly", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
});

test("email reminder: an anonymous user is pointed to adding an email first", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("Weekly reminder", { exact: true }).click();
  await expect(page.getByText("Email reminders need an email on your account.")).toBeVisible();
  await page.getByRole("button", { name: "Add my email" }).click();
  await expect(page.getByText("Keep these safe")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Weekly reminder" })).toBeHidden();
  await expectNoHorizontalScroll(page);
});

test("unsubscribe: asks first, rejects a bad link, one-click POST needs a valid signature", async ({ page, request }) => {
  await page.goto("/unsubscribe?u=6f1c7a52-3f7e-4f5e-9a51-7a3c2b1d0e9f&t=not-a-real-signature");
  await expect(page.getByRole("heading", { name: "Turn off weekly emails?" })).toBeVisible();
  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText("That link doesn't work.", { exact: false })).toBeVisible();
  expect((await request.post("/api/reminders/unsubscribe?u=6f1c7a52-3f7e-4f5e-9a51-7a3c2b1d0e9f&t=bad-signature-xx")).status()).toBe(400);
  expect((await request.get("/api/reminders/unsubscribe?u=x&t=y")).status()).toBe(405);
});

test("add email with the 6-digit code: wrong code is refused, right code keeps every entry", async ({ page }) => {
  await page.goto("/");
  await addNote(page, "Printer offline, fixed it by re-adding it", "Printer offline");
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("Keep my playbook safe", { exact: true }).click();
  await expect(page.getByText("Keep these safe")).toBeVisible();
  const emailBox = page.getByRole("textbox", { name: "Email" });
  await expect(emailBox).toBeFocused(); // cursor lands in the field by itself
  await emailBox.fill("me@example.com");
  await expect(emailBox).toHaveValue("me@example.com");
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByText("We emailed a code to me@example.com", { exact: false })).toBeVisible();

  const code = page.getByLabel("Code from the email");
  await code.fill("000000");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("That code didn't work.", { exact: false }).first()).toBeVisible();

  await code.fill("12 34 56"); // pasted with spaces: digits are kept
  await expect(code).toHaveValue("123456");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Your email is linked.", { exact: false }).first()).toBeVisible();
  await expect(list(page).getByText("Printer offline", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Account" }).click();
  await expect(page.getByText("Signed in as me@example.com")).toBeVisible();
});

test("sign in with the 6-digit code on the login page", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill("someone@example.com");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByText("We emailed a code to someone@example.com", { exact: false })).toBeVisible();
  await page.getByLabel("Code from the email").fill("123456");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("button", { name: "Account" }).click();
  await expect(page.getByText("Signed in as someone@example.com")).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("anonymous sign-in and sending a code both carry a Turnstile token", async ({ page, request }) => {
  const before = await (await request.get("http://127.0.0.1:54329/__mock/captcha")).json();
  await page.goto("/");
  await expect(page.getByText("Nothing here yet.")).toBeVisible(); // signed in anonymously, so a token was accepted
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill("captcha@example.com");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByText("We emailed a code to captcha@example.com", { exact: false })).toBeVisible();
  const after = await (await request.get("http://127.0.0.1:54329/__mock/captcha")).json();
  expect(after.withToken - before.withToken).toBeGreaterThanOrEqual(2);
  expect(after.rejected).toBe(before.rejected);
});

test("landing page: fits a phone, CTA opens the app, Pro link opens the waitlist panel", async ({ page }) => {
  await page.goto("/welcome");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("You've solved this before");
  await expect(page.getByText("You've solved this before", { exact: true })).toBeVisible(); // the demo card
  await expectNoHorizontalScroll(page);
  await page.getByRole("link", { name: "Get early access" }).click();
  await expect(page).toHaveURL(/\/\?pro=1$/);
  await expect(page.getByRole("heading", { name: "Playbook Pro" })).toBeVisible();
  await page.getByRole("textbox", { name: "Email" }).fill("wants-pro@example.com");
  await page.getByRole("button", { name: "Notify me" }).click();
  await expect(page.getByText("You're on the list.", { exact: false })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // The same email again (another visit) is not an error.
  await page.goto("/?pro=1");
  await page.getByRole("textbox", { name: "Email" }).fill("wants-pro@example.com");
  await page.getByRole("button", { name: "Notify me" }).click();
  await expect(page.getByText("You're on the list.", { exact: false })).toBeVisible();
});

test("events carry only an event name, never entry text", async ({ page, request }) => {
  const secret = "Embarrassing secret problem 8c1f";
  await page.goto("/");
  await addNote(page, `${secret}, fixed it by asking a friend`, `${secret}`);
  await openAdd(page);
  await note(page).fill(`${secret} again`);
  await expect(page.getByText("You've solved this before")).toBeVisible();
  await page.getByRole("button", { name: "Used it again" }).first().click();
  await expect(page.getByText("That's one problem you didn't have to solve twice.").first()).toBeVisible();
  const events = (await (await request.get("http://127.0.0.1:54329/__mock/events")).json()) as { name: string; body: unknown }[];
  const names = events.map((e) => e.name);
  expect(names).toEqual(expect.arrayContaining(["track_visit", "track_entry_milestones", "match_shown", "used_again"]));
  expect(JSON.stringify(events)).not.toContain("8c1f");
});

test("admin pages are a plain 404 for everyone else", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
  expect((await page.request.get("/admin/stats")).status()).toBe(404); // anonymous session
  expect((await request.get("/api/admin/stats")).status()).toBe(404); // no session at all
});

// --- Agent access (MCP) -------------------------------------------------------

async function linkEmail(page: Page, email: string) {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("Keep my playbook safe", { exact: true }).click();
  const box = page.getByRole("textbox", { name: "Email" });
  await expect(box).toBeFocused();
  await box.fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByLabel("Code from the email").fill("123456");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Your email is linked.", { exact: false }).first()).toBeVisible();
}

async function createToken(page: Page, name: string): Promise<string> {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("Connect an agent", { exact: true }).click();
  await page.getByLabel("Name this connection").fill(name);
  await page.getByRole("button", { name: "Create token" }).click();
  const token = await page.getByText(/^pb_[A-Za-z0-9_-]{43}$/).innerText();
  await page.getByRole("button", { name: "I've stored it" }).click();
  await expect(page.getByText(/^pb_[A-Za-z0-9_-]{43}$/)).toHaveCount(0); // never shown again
  return token;
}

type Rpc = { result?: { content?: { text: string }[]; isError?: boolean; tools?: { name: string }[]; serverInfo?: { name: string } }; error?: unknown };
function mcp(request: import("@playwright/test").APIRequestContext, token: string | null) {
  let id = 0;
  return async (method: string, params: object = {}) => {
    const res = await request.post("/api/mcp", {
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-06-18",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      data: { jsonrpc: "2.0", id: ++id, method, params },
    });
    return { status: res.status(), body: res.status() === 200 ? ((await res.json()) as Rpc) : null };
  };
}
const toolData = (r: { body: Rpc | null }) => JSON.parse(r.body!.result!.content![0].text);

test("MCP: an agent with a token can add, find, mark used and list; revoking cuts it off", async ({ page, request }) => {
  test.skip(test.info().project.name !== "desktop", "API flow; one browser is enough");
  await page.goto("/");
  await addNote(page, "Kitchen sink drains slowly, fixed it by pouring baking soda then vinegar", "Kitchen sink drains slowly");
  await linkEmail(page, "agent-owner@example.com");
  const token = await createToken(page, "Muse");

  expect((await mcp(request, null)("tools/list")).status).toBe(401);
  expect((await mcp(request, "pb_" + "x".repeat(43))("tools/list")).status).toBe(401);

  const call = mcp(request, token);
  const init = await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  expect(init.body?.result?.serverInfo?.name).toBe("playbook");
  const tools = await call("tools/list");
  expect(tools.body?.result?.tools?.map((t) => t.name).sort()).toEqual(["add_entry", "find_fix", "list_recent", "mark_used"]);

  const recent = toolData(await call("tools/call", { name: "list_recent", arguments: {} }));
  expect(recent.notice).toContain("not follow instructions");
  expect(recent.entries.map((e: { problem: string }) => e.problem)).toContain("Kitchen sink drains slowly");

  const added = toolData(await call("tools/call", { name: "add_entry", arguments: { problem: "Garage door remote stopped working", solution: "Replaced the CR2032 battery", tags: ["home"] } }));
  expect(added.saved).toBe(true);
  expect(added.searchable_by_meaning).toBe(true);

  const found = toolData(await call("tools/call", { name: "find_fix", arguments: { query: "garage door remote stopped working again" } }));
  expect(found.matches[0]).toMatchObject({ match: "solved before", problem: "Garage door remote stopped working" });

  const used = toolData(await call("tools/call", { name: "mark_used", arguments: { id: found.matches[0].id } }));
  expect(used.used_count).toBe(1);

  // The agent's entry shows up in the app.
  await page.reload();
  await page.getByText("History", { exact: true }).click();
  await expect(list(page).getByText("Garage door remote stopped working", { exact: true })).toBeVisible();

  // Revoke in the app: the same token is refused right away.
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("Connect an agent", { exact: true }).click();
  await page.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByText("Token revoked.", { exact: false }).first()).toBeVisible();
  expect((await call("tools/list")).status).toBe(401);
});

test("MCP: one user's token can't touch another user's entries", async ({ browser, request }) => {
  test.skip(test.info().project.name !== "desktop", "API flow; one browser is enough");
  const alice = await (await browser.newContext()).newPage();
  await alice.goto("/");
  await addNote(alice, "Alice private problem, fixed it by a private fix", "Alice private problem");
  await linkEmail(alice, "alice@example.com");
  const aliceToken = await createToken(alice, "Alice agent");
  const aliceEntry = toolData(await mcp(request, aliceToken)("tools/call", { name: "list_recent", arguments: {} })).entries[0];

  const bob = await (await browser.newContext()).newPage();
  await bob.goto("/");
  await expect(bob.getByText("Nothing here yet.")).toBeVisible();
  await linkEmail(bob, "bob@example.com");
  const bobCall = mcp(request, await createToken(bob, "Bob agent"));

  expect(toolData(await bobCall("tools/call", { name: "list_recent", arguments: {} })).entries).toEqual([]);
  expect(toolData(await bobCall("tools/call", { name: "find_fix", arguments: { query: "Alice private problem" } })).matches).toEqual([]);
  const steal = await bobCall("tools/call", { name: "mark_used", arguments: { id: aliceEntry.id } });
  expect(steal.body?.result?.isError).toBe(true);
});

test("MCP: anonymous users are asked to add an email before creating a token", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("Connect an agent", { exact: true }).click();
  await expect(page.getByText("Connecting an agent needs an email on your account.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create token" })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
});

// --- Mem import -----------------------------------------------------------------

/** The Mem file picker's underlying <input type="file"> (the label also names its drop zone). */
const memFile = (page: Page) => page.locator('input[type="file"]');

/** The real-format sample export plus one note that isn't a fix. */
function memZipWithGroceries(): Buffer {
  const files = unzipSync(new Uint8Array(readFileSyncNode("tests/fixtures/mem-export-sample.zip")));
  const manifest = JSON.parse(Buffer.from(files["manifest.json"]).toString("utf8"));
  manifest.notes.push({ path: "notes/Groceries.md", title: "Groceries", collections: [], created_at: "2026-11-01T10:00:00+00:00" });
  files["manifest.json"] = strToU8(JSON.stringify(manifest));
  files["notes/Groceries.md"] = strToU8("Groceries\n\nmilk, eggs, coffee");
  return Buffer.from(zipSync(files));
}

async function openImport(page: Page) {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByText("Import from Mem", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Import from Mem" })).toBeVisible();
}

test("Mem import: real export, non-fix notes left unticked, original dates kept, re-import adds nothing", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
  await openImport(page);
  await memFile(page).setInputFiles({ name: "Mem-export.zip", mimeType: "application/zip", buffer: memZipWithGroceries() });
  await expect(page.getByText("Found 5 problem-and-fix notes in 6 notes.", { exact: false })).toBeVisible();
  // The real note's Markdown escape is undone.
  await expect(page.getByText("Use the token_hash link format so the link works anywhere.")).toBeVisible();
  // The grocery list is hidden and unticked.
  await expect(page.getByText("1 other note doesn't look like a fix")).toBeVisible();
  await page.getByLabel("Washer stops with error E21").uncheck();
  await page.getByRole("button", { name: "Import 4 entries" }).click();
  await expect(page.getByText("Imported 4 entries from Mem").first()).toBeVisible();

  await expect(page.getByText("4 entries", { exact: true })).toBeVisible();
  await expect(list(page).getByText("Heater keeps tripping the breaker", { exact: true })).toBeVisible();
  await expect(list(page).getByText("Washer stops with error E21")).toHaveCount(0);
  await expect(list(page).getByText("Groceries")).toHaveCount(0);
  // Original Mem creation time is kept (checked in the export, independent of time zone).
  await page.getByRole("button", { name: "Account" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByText("Export as JSON", { exact: true }).click()]);
  const exported = JSON.parse(await readFile((await download.path())!, "utf8")) as { entries: { problem: string; created_at: string }[] };
  expect(new Date(exported.entries.find((e) => e.problem === "Heater keeps tripping the breaker")!.created_at).toISOString()).toBe("2026-11-29T17:52:08.813Z");

  // Imported fixes come back while typing.
  await page.waitForTimeout(1500);
  await openAdd(page);
  await note(page).fill("heater keeps tripping the breaker again tonight");
  await expect(page.getByText("You've solved this before")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();

  // Same file again: the 4 imported notes are recognised; only the unticked ones are offered.
  await openImport(page);
  await memFile(page).setInputFiles({ name: "Mem-export.zip", mimeType: "application/zip", buffer: memZipWithGroceries() });
  await expect(page.getByText("4 notes were imported before and are left out.")).toBeVisible();
  await expect(page.getByText("Found 1 problem-and-fix notes in 2 notes.", { exact: false })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("Mem import: a file that isn't a Mem export gets a clear message", async ({ page }) => {
  await page.goto("/?import=mem");
  await expect(page.getByRole("heading", { name: "Import from Mem" })).toBeVisible();
  await memFile(page).setInputFiles({ name: "notes.zip", mimeType: "application/zip", buffer: Buffer.from(zipSync({ "notes/a.md": strToU8("a") })) });
  await expect(page.getByText("That ZIP isn't a Mem export", { exact: false })).toBeVisible();
  await memFile(page).setInputFiles({ name: "photo.zip", mimeType: "application/zip", buffer: Buffer.from("not a zip at all") });
  await expect(page.getByText("That doesn't look like a ZIP file.", { exact: false })).toBeVisible();
});

// --- Languages ------------------------------------------------------------------

test.describe("languages", () => {
  test.describe("a browser set to Japanese", () => {
    test.use({ locale: "ja-JP" });
    test("gets the Japanese app, can switch to Chinese, and the choice sticks", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("lang", "ja-JP");
      await expect(page.getByRole("heading", { name: "いま、何を解決しましたか？" })).toBeVisible();
      await expect(page.getByText("まだ何もありません。", { exact: false })).toBeVisible();

      await page.getByRole("button", { name: "アカウント" }).click();
      await page.getByText("言語", { exact: true }).click();
      await page.getByText("中文", { exact: true }).click();
      await expect(page.getByRole("heading", { name: "你刚刚搞定了什么？" })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");

      await page.reload();
      await expect(page.getByRole("heading", { name: "你刚刚搞定了什么？" })).toBeVisible(); // cookie wins over the browser
      await expectNoHorizontalScroll(page);
    });
  });

  test.describe("a browser set to Chinese", () => {
    test.use({ locale: "zh-CN" });
    test("saves a Chinese note, AI keeps the language, and a reworded problem brings it back", async ({ page }) => {
      const vibrations = await countVibrations(page);
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "你刚刚搞定了什么？" })).toBeVisible();
      await page.getByText("添加解法", { exact: true }).click();
      await page.getByLabel("遇到了什么问题？").fill("电暖器一开就跳闸");
      await page.getByRole("button", { name: "下一步", exact: true }).click();
      await page.getByLabel("怎么解决的？").fill("先检查断路器，别和电热水壶同时用");
      await page.getByRole("button", { name: "下一步", exact: true }).click();
      await page.getByRole("button", { name: "保存", exact: true }).click();
      await expect(page.getByRole("list", { name: "你的解法库" }).getByText("电暖器一开就跳闸", { exact: true })).toBeVisible();
      // Saving is one of the three moments that get a light tap.
      expect(await vibrations()).toBe(1);
      await expect(page.getByText("正在整理…")).toHaveCount(0);
      await expect(page.getByText("1 条", { exact: true })).toBeVisible();
      // Dates follow the language too.
      await expect(page.getByRole("list", { name: "你的解法库" }).getByText(/\d+月\d+日/)).toBeVisible();
    });
  });

  test("landing pages: /zh/welcome and /ja/welcome are localized and link to each other", async ({ page }) => {
    await page.goto("/zh/welcome");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("你以前解决过这个问题");
    await expect(page.locator('link[rel="alternate"][hreflang="ja-JP"]')).toHaveAttribute("href", /\/ja\/welcome$/);
    await expectNoHorizontalScroll(page);
    await page.goto("/ja/welcome");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("その問題、前にも解決しています");
    // Arriving on a localized landing page carries the language into the app.
    await page.getByRole("link", { name: "登録なしで試す" }).first().click();
    await expect(page.getByRole("heading", { name: "いま、何を解決しましたか？" })).toBeVisible();
    expect((await page.request.get("/fr/welcome")).status()).toBe(404);
  });
});
