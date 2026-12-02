"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Layout, LayoutContent, LayoutHeader } from "@astryxdesign/core/Layout";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Icon } from "@astryxdesign/core/Icon";
import { Spinner } from "@astryxdesign/core/Spinner";
import { useToast } from "@astryxdesign/core/Toast";
import { BookOpenIcon } from "lucide-react";
import { useCopy } from "@/lib/i18n/client";
import { useSession } from "@/lib/auth/use-session";
import { useTurnstile } from "@/lib/auth/use-turnstile";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import type { Entry, EntryInput } from "@/lib/entries/schema";

/** Entries that still need an AI split or an embedding. */
const needsProcessing = (e: Entry) => e.ai_status === "pending" || !e.embedding_model;
/** Catch-up work done per page load (e.g. M1 entries saved before search existed). */
const BACKFILL_PER_LOAD = 10;
import {
  saveFix,
  deleteEntry,
  exportEntries,
  listEntries,
  markUsed,
  processEntry,
  restoreEntry,
  updateEntry,
  type ActionResult,
} from "@/app/actions/entries";
import { AddFlow } from "./AddFlow";
import { HomeView } from "./HomeView";
import { HistoryView } from "./HistoryView";
import { AnimatePresence } from "motion/react";
import { MotionVStack, useEnter } from "./motion/primitives";
import { hasFlowDraft } from "@/lib/entries/draft";
import { UpgradeBanner } from "./UpgradeBanner";
import { AccountMenu } from "./AccountMenu";
import { BrainDumpPanel } from "./BrainDumpPanel";
import { ReminderPanel } from "./ReminderPanel";
import { ProPanel } from "./ProPanel";
import { AgentPanel } from "./AgentPanel";
import { ImportPanel } from "./ImportPanel";
import { emailLinked } from "@/app/actions/growth";
import { useHaptics } from "@/lib/haptics";

/** A tool from the menu. While one is open it is the whole screen; home comes back when it closes. */
type Panel = "dump" | "reminder" | "pro" | "agent" | "import" | "email" | null;
type View = "home" | "add" | "history";
type InstallPrompt = Event & { prompt: () => Promise<void> };

/** Last loaded list per user, so the app still shows entries offline. */
const cacheKey = (userId: string) => `playbook:entries:v1:${userId}`;
function writeCache(userId: string, entries: Entry[]) {
  try {
    window.localStorage.setItem(cacheKey(userId), JSON.stringify(entries));
  } catch {
    // storage full or disabled: offline view is a nice-to-have
  }
}
function readCache(userId: string): Entry[] | null {
  try {
    const raw = window.localStorage.getItem(cacheKey(userId));
    return raw ? (JSON.parse(raw) as Entry[]) : null;
  } catch {
    return null;
  }
}

/** Ask an anonymous user for an email once they have this many entries worth keeping. */
const UPGRADE_PROMPT_AFTER = 3;
const UPGRADE_DISMISSED_KEY = "playbook:upgrade-dismissed:v1";

export function PlaybookApp() {
  const copy = useCopy();
  const enter = useEnter();
  const { mountChallenge, getToken: getCaptchaToken } = useTurnstile();
  const session = useSession({ getCaptchaToken });
  const showToast = useToast();
  const haptic = useHaptics();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isUpgradeDismissed, setIsUpgradeDismissed] = useState(true);
  const upgradeRef = useRef<HTMLElement>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [isFromReminder, setIsFromReminder] = useState(false);
  const [isSlowStart, setIsSlowStart] = useState(false);
  const [view, setView] = useState<View>("home");
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [hasDraft, setHasDraft] = useState(false);

  const userId = session.status === "ready" ? session.user.id : null;
  const isAnonymous = session.status === "ready" && session.isAnonymous;

  const toastError = useCallback(
    (result: ActionResult<unknown>) => {
      const body =
        !result.ok && result.error === "unauthorized"
          ? copy.errors.notSignedIn
          : (!result.ok && result.message) || copy.errors.generic;
      showToast({ body, type: "error", uniqueID: "error" });
    },
    [showToast, copy.errors.generic, copy.errors.notSignedIn],
  );

  const replaceEntry = useCallback((entry: Entry) => {
    setEntries((list) => list?.map((e) => (e.id === entry.id ? entry : e)) ?? null);
  }, []);

  /** Runs the AI split / embedding and swaps in the finished entry. Failures are silent: the text is already saved. */
  const finish = useCallback(
    async (id: string) => {
      const result = await processEntry(id);
      if (result.ok) replaceEntry(result.data);
    },
    [replaceEntry],
  );

  const load = useCallback(async () => {
    setLoadFailed(false);
    const result = await listEntries().catch(() => null);
    if (!result?.ok) {
      const cached = userId && !navigator.onLine ? readCache(userId) : null;
      if (cached) {
        setEntries(cached);
        setIsOffline(true);
      } else setLoadFailed(true);
      return;
    }
    setIsOffline(false);
    setEntries(result.data);
    for (const entry of result.data.filter(needsProcessing).slice(0, BACKFILL_PER_LOAD)) await finish(entry.id);
  }, [finish, userId]);

  // Keep the offline copy current.
  useEffect(() => {
    if (userId && entries && !isOffline) writeCache(userId, entries);
  }, [userId, entries, isOffline]);

  // Install prompt (Chrome/Android), reminder deep link, back-online reload.
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as InstallPrompt);
    };
    const onOnline = () => void load();
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("online", onOnline);
    const params = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the URL once on mount
    setIsFromReminder(params.get("from") === "reminder");
    // From the weekly reminder, or with a half-written fix: go straight to the cards.
    const draft = hasFlowDraft();
    setHasDraft(draft);
    if (params.get("from") === "reminder" || draft) setView("add");
    // /welcome links here with ?pro=1 so the fake-door click is counted for a real session.
    if (params.get("pro") === "1") setPanel("pro");
    if (params.get("import") === "mem") setPanel("import");
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("online", onOnline);
    };
  }, [load]);

  useEffect(() => {
    if (!userId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on session change
    void load();
  }, [userId, load]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from localStorage
    setIsUpgradeDismissed(window.localStorage.getItem(UPGRADE_DISMISSED_KEY) === "1");
  }, []);

  const handleSave = async (problem: string, solution: string) => {
    haptic(); // still inside the tap, which browsers require
    const result = await saveFix(problem, solution);
    if (!result.ok) {
      toastError(result);
      return false;
    }
    const saved = result.data;
    setEntries((list) => [saved, ...(list ?? [])]);
    const dismiss = showToast({
      body: copy.capture.saved,
      uniqueID: "saved",
      endContent: (
        <Button
          label={copy.capture.undo}
          variant="ghost"
          size="sm"
          onClick={async () => {
            dismiss();
            setEntries((list) => list?.filter((e) => e.id !== saved.id) ?? null);
            const undo = await deleteEntry(saved.id);
            if (!undo.ok) {
              setEntries((list) => [saved, ...(list ?? [])]);
              toastError(undo);
            }
          }}
        />
      ),
    });
    void finish(saved.id);
    setHighlightId(saved.id);
    setHasDraft(false);
    setView("history");
    window.scrollTo({ top: 0, behavior: "smooth" });
    return true;
  };

  const handleUpdate = async (id: string, input: EntryInput) => {
    const result = await updateEntry(id, input);
    if (!result.ok) {
      toastError(result);
      return false;
    }
    replaceEntry(result.data);
    showToast({ body: copy.capture.saved, uniqueID: "saved" });
    if (needsProcessing(result.data)) void finish(id);
    return true;
  };

  const handleDelete = async (entry: Entry) => {
    const before = entries;
    setEntries((list) => list?.filter((e) => e.id !== entry.id) ?? null);
    const result = await deleteEntry(entry.id);
    if (!result.ok) {
      setEntries(before);
      toastError(result);
      return;
    }
    const dismiss = showToast({
      body: copy.list.deleted,
      uniqueID: "deleted",
      endContent: (
        <Button
          label={copy.capture.undo}
          variant="ghost"
          size="sm"
          onClick={async () => {
            dismiss();
            const restored = await restoreEntry(entry);
            if (!restored.ok) {
              toastError(restored);
              return;
            }
            setEntries((list) =>
              [restored.data, ...(list ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)),
            );
            void finish(restored.data.id);
          }}
        />
      ),
    });
  };

  const toastAgent = useCallback(
    (body: string, isError?: boolean) => showToast({ body, type: isError ? "error" : "info", uniqueID: "agent" }),
    [showToast],
  );

  const handleUse = async (id: string) => {
    haptic();
    const result = await markUsed(id);
    if (!result.ok) {
      toastError(result);
      return;
    }
    const { used_count, last_used_at, total_uses } = result.data;
    setEntries((list) => list?.map((e) => (e.id === id ? { ...e, used_count, last_used_at } : e)) ?? null);
    showToast({
      body: total_uses === 1 ? copy.used.firstTime : copy.used.again(used_count),
      uniqueID: "used",
    });
  };

  const handleDumpSaved = (saved: Entry[]) => {
    setPanel(null);
    setView("history");
    setEntries((list) => [...saved, ...(list ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)));
    showToast({ body: copy.dump.saved(saved.length), uniqueID: "dump" });
    void (async () => {
      for (const entry of saved) await finish(entry.id);
    })();
  };

  const handleImportSaved = (saved: Entry[], note?: string) => {
    setPanel(null);
    setView("history");
    setEntries((list) => [...saved, ...(list ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)));
    showToast({ body: [copy.importMem.saved(saved.length), note].filter(Boolean).join(" "), uniqueID: "import" });
    // Embed in the background so imported fixes show up while typing.
    void (async () => {
      for (const entry of saved) await finish(entry.id);
    })();
  };

  const handleExport = async () => {
    const result = await exportEntries();
    if (!result.ok) {
      toastError(result);
      return;
    }
    const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `playbook-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSignOut = async () => {
    await getBrowserSupabase().auth.signOut();
    // Full reload on purpose: it drops all in-memory entries and starts a fresh anonymous session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  };

  const dismissUpgrade = () => {
    window.localStorage.setItem(UPGRADE_DISMISSED_KEY, "1");
    setIsUpgradeDismissed(true);
  };

  // The gentle ask on home, once there is something worth keeping. From the menu it opens as its own screen.
  const showUpgrade = isAnonymous && !isUpgradeDismissed && (entries?.length ?? 0) >= UPGRADE_PROMPT_AFTER;

  // Starting the session normally takes under a second. If it doesn't, the
  // Turnstile check is probably waiting on the user: say so instead of hanging.
  useEffect(() => {
    if (session.status !== "loading") return;
    const timer = window.setTimeout(() => setIsSlowStart(true), 4000);
    return () => window.clearTimeout(timer);
  }, [session.status]);

  // A tool opens at the top of its own screen.
  useEffect(() => {
    if (panel) window.scrollTo({ top: 0 });
  }, [panel]);

  // Email from the menu: put the cursor in the field once the menu (a bottom sheet on phones) has handed focus back.
  useEffect(() => {
    if (panel !== "email") return;
    const timer = window.setTimeout(() => upgradeRef.current?.querySelector<HTMLInputElement>('input[type="email"]')?.focus(), 400);
    return () => window.clearTimeout(timer);
  }, [panel]);

  return (
    <Layout
      height="auto"
      contentWidth={640}
      padding={4}
      header={
        <LayoutHeader>
          <HStack gap={2} hAlign="between" vAlign="center">
            <Button
              label={copy.home.home}
              variant="ghost"
              icon={<Icon icon={BookOpenIcon} size="md" color="accent" />}
              onClick={() => {
                setPanel(null);
                setHasDraft(hasFlowDraft());
                setView("home");
              }}
            >
              <Text type="large" weight="bold">
                {copy.appName}
              </Text>
            </Button>
            {session.status === "ready" && (
              <AccountMenu
                isAnonymous={session.isAnonymous}
                email={session.email}
                onAddEmail={() => setPanel("email")}
                onExport={handleExport}
                onSignOut={handleSignOut}
                onAddSeveral={() => setPanel("dump")}
                onReminder={() => setPanel("reminder")}
                onPro={() => setPanel("pro")}
                onAgent={() => setPanel("agent")}
                onImport={() => setPanel("import")}
                onInstall={
                  installPrompt
                    ? async () => {
                        await installPrompt.prompt();
                        setInstallPrompt(null);
                      }
                    : undefined
                }
              />
            )}
          </HStack>
        </LayoutHeader>
      }
      content={
        <LayoutContent role="main">
          <VStack gap={8} paddingBlock={4}>
            {session.status === "error" && <Banner status="error" title={copy.errors.session} />}
            {/* Turnstile renders its challenge box here, only when Cloudflare asks for one. */}
            {session.status === "loading" && isSlowStart && (
              <Text type="supporting" color="secondary" justify="center" display="block">
                {copy.security.checking}
              </Text>
            )}
            <VStack ref={mountChallenge} hAlign="center" />
            {isOffline && <Banner status="warning" title={copy.offline.banner} />}

            {panel ? (
              // A menu tool is the whole screen: one card, closed with its own Cancel or the logo.
              <AnimatePresence mode="wait" initial={false}>
                <MotionVStack key={panel} {...enter}>
                  {panel === "reminder" && (
                    <ReminderPanel
                      email={session.status === "ready" && !session.isAnonymous ? session.email : null}
                      onAddEmail={() => setPanel("email")}
                      onClose={() => setPanel(null)}
                      onToast={(body, isError) => showToast({ body, type: isError ? "error" : "info", uniqueID: "reminder" })}
                    />
                  )}
                  {panel === "import" && session.status === "ready" && (
                    <ImportPanel
                      onSaved={handleImportSaved}
                      onClose={() => setPanel(null)}
                      onError={(message) => showToast({ body: message || copy.errors.generic, type: "error", uniqueID: "error" })}
                    />
                  )}
                  {panel === "agent" && session.status === "ready" && (
                    <AgentPanel
                      email={session.isAnonymous ? null : session.email}
                      onAddEmail={() => setPanel("email")}
                      onClose={() => setPanel(null)}
                      onToast={toastAgent}
                    />
                  )}
                  {panel === "pro" && session.status === "ready" && (
                    <ProPanel email={session.isAnonymous ? null : session.email} onClose={() => setPanel(null)} />
                  )}
                  {panel === "dump" && (
                    <BrainDumpPanel
                      onSaved={handleDumpSaved}
                      onClose={() => setPanel(null)}
                      onError={(message) => showToast({ body: message || copy.errors.generic, type: "error", uniqueID: "error" })}
                    />
                  )}
                  {panel === "email" && (
                    <VStack ref={upgradeRef}>
                      <UpgradeBanner
                        onDismiss={() => setPanel(null)}
                        onLinked={() => {
                          setPanel(null);
                          showToast({ body: copy.code.linked, uniqueID: "linked" });
                          void emailLinked();
                        }}
                      />
                    </VStack>
                  )}
                </MotionVStack>
              </AnimatePresence>
            ) : (
              <>
                <AnimatePresence mode="wait" initial={false}>
                  {view === "home" && (
                    <MotionVStack key="home" {...enter}>
                      <HomeView
                        entryCount={entries ? entries.length : null}
                        hasDraft={hasDraft}
                        isFromReminder={isFromReminder}
                        // Typing can start while the session is still being set up; only Save waits for it.
                        isDisabled={session.status === "error"}
                        onAdd={() => setView("add")}
                        onHistory={() => {
                          setHighlightId(null);
                          setView("history");
                        }}
                        onBrainDump={() => setPanel("dump")}
                      />
                    </MotionVStack>
                  )}
                  {view === "add" && (
                    <MotionVStack key="add" {...enter}>
                      <AddFlow
                        onSave={handleSave}
                        onUse={handleUse}
                        onCancel={() => {
                          setHasDraft(hasFlowDraft());
                          setView("home");
                        }}
                        isDisabled={session.status !== "ready" || isOffline}
                      />
                    </MotionVStack>
                  )}
                </AnimatePresence>

                {showUpgrade && (
                  <VStack ref={upgradeRef}>
                    <UpgradeBanner
                      onDismiss={dismissUpgrade}
                      onLinked={() => {
                        showToast({ body: copy.code.linked, uniqueID: "linked" });
                        void emailLinked();
                      }}
                    />
                  </VStack>
                )}

                {view === "history" &&
                  (loadFailed ? (
                    <Banner
                      status="error"
                      title={copy.errors.generic}
                      endContent={<Button label={copy.errors.retry} size="sm" onClick={load} />}
                    />
                  ) : entries === null ? (
                    session.status !== "error" && (
                      <HStack hAlign="center" padding={6}>
                        <Spinner label={copy.list.loading} />
                      </HStack>
                    )
                  ) : (
                    <HistoryView
                      entries={entries}
                      highlightId={highlightId}
                      onAdd={() => setView("add")}
                      onUpdate={handleUpdate}
                      onDelete={handleDelete}
                      onUse={handleUse}
                    />
                  ))}
              </>
            )}

            <Text type="supporting" color="secondary" justify="center" display="block">
              {copy.privacy}
            </Text>
          </VStack>
        </LayoutContent>
      }
    />
  );
}
