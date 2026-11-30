"use client";

import { useState } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { FileInput } from "@astryxdesign/core/FileInput";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Banner } from "@astryxdesign/core/Banner";
import { useCopy } from "@/lib/i18n/client";
import type { Entry } from "@/lib/entries/schema";
import { MAX_ZIP_BYTES, MemExportError, parseMemExport } from "@/lib/import/mem";
import { previewMemBatch, saveMemImport, type ImportCandidate } from "@/app/actions/import";

const BATCH = 20;
const SAVE_CHUNK = 100;

type Stage =
  | { kind: "pick"; error?: string }
  | { kind: "working"; message: string }
  | { kind: "review"; items: (ImportCandidate & { keep: boolean })[]; mode: "ai" | "plain"; notes: string[] };

/** Mem export → candidates → user keeps some → saved as source 'mem_import'. Inline, never a modal. */
export function ImportPanel({
  onSaved,
  onClose,
  onError,
}: {
  onSaved: (entries: Entry[], note?: string) => void;
  onClose: () => void;
  onError: (message?: string) => void;
}) {
  const copy = useCopy();
  const c = copy.importMem;
  const [stage, setStage] = useState<Stage>({ kind: "pick" });
  const [showOther, setShowOther] = useState(false);

  const read = async (file: File) => {
    setStage({ kind: "working", message: c.reading });
    let parsed;
    try {
      parsed = parseMemExport(new Uint8Array(await file.arrayBuffer()));
    } catch (e) {
      const code = e instanceof MemExportError ? (e.message as keyof typeof c.errors) : "not-a-zip";
      setStage({ kind: "pick", error: c.errors[code] ?? c.errors["not-a-zip"] });
      return;
    }

    const items: ImportCandidate[] = [];
    let already = 0;
    let mode: "ai" | "plain" = "ai";
    for (let i = 0; i < parsed.notes.length; i += BATCH) {
      setStage({ kind: "working", message: c.sorting(i, parsed.notes.length) });
      const batch = parsed.notes.slice(i, i + BATCH).map(({ key, title, body, created_at }) => ({ key, title, body, created_at }));
      const result = await previewMemBatch(batch);
      if (!result.ok) {
        onError(result.message);
        setStage({ kind: "pick" });
        return;
      }
      items.push(...result.data.candidates);
      already += result.data.alreadyImported;
      if (result.data.mode === "plain") mode = "plain";
    }

    const notes = [
      already ? c.alreadyImported(already) : null,
      parsed.skipped ? c.skipped(parsed.skipped) : null,
      parsed.overLimit ? c.overLimit(parsed.overLimit) : null,
    ].filter((n): n is string => Boolean(n));
    setShowOther(false);
    setStage({ kind: "review", items: items.map((it) => ({ ...it, keep: it.is_fix })), mode, notes });
  };

  const save = async (items: (ImportCandidate & { keep: boolean })[]) => {
    const kept = items.filter((it) => it.keep);
    const saved: Entry[] = [];
    for (let i = 0; i < kept.length; i += SAVE_CHUNK) {
      setStage({ kind: "working", message: c.saving(i, kept.length) });
      const chunk = kept.slice(i, i + SAVE_CHUNK).map((it) => ({
        key: it.key,
        created_at: it.created_at,
        problem: it.problem,
        solution: it.solution,
        context: it.context,
        tags: it.tags,
      }));
      const result = await saveMemImport(chunk);
      if (!result.ok) {
        onError(result.message);
        if (saved.length) onSaved(saved);
        setStage({ kind: "pick" });
        return;
      }
      saved.push(...result.data.saved);
    }
    onSaved(saved, saved.length > 30 ? c.searchLater : undefined);
  };

  const toggle = (key: string, keep: boolean) =>
    setStage((s) => (s.kind === "review" ? { ...s, items: s.items.map((it) => (it.key === key ? { ...it, keep } : it)) } : s));

  const renderItem = (it: ImportCandidate & { keep: boolean }) => (
    <VStack as="li" key={it.key}>
      <CheckboxInput
        label={it.problem}
        description={it.solution ?? copy.list.noSolution}
        value={it.keep}
        onChange={(keep) => toggle(it.key, keep)}
      />
    </VStack>
  );

  return (
    <Card padding={4}>
      <VStack gap={4}>
        <VStack gap={1}>
          <Heading level={2}>{c.heading}</Heading>
          <Text type="supporting" color="secondary">
            {c.description}
          </Text>
        </VStack>

        {stage.kind === "pick" && (
          <>
            {stage.error && <Banner status="error" title={stage.error} />}
            <FileInput
              label={c.fileLabel}
              value={null}
              accept=".zip,application/zip"
              maxSize={MAX_ZIP_BYTES}
              onChange={(f) => {
                const file = Array.isArray(f) ? f[0] : f;
                if (file) void read(file);
              }}
            />
            <HStack>
              <Button label={c.cancel} variant="ghost" onClick={onClose} />
            </HStack>
          </>
        )}

        {stage.kind === "working" && (
          <Text aria-live="polite">{stage.message}</Text>
        )}

        {stage.kind === "review" &&
          (() => {
            const fixes = stage.items.filter((it) => it.is_fix);
            const other = stage.items.filter((it) => !it.is_fix);
            const kept = stage.items.filter((it) => it.keep).length;
            return (
              <>
                {stage.items.length === 0 ? (
                  <Text weight="medium">{c.nothingNew}</Text>
                ) : (
                  <Text weight="medium">
                    {stage.mode === "plain" ? c.foundPlain(stage.items.length) : c.found(fixes.length, stage.items.length)}
                  </Text>
                )}
                {stage.notes.map((n) => (
                  <Text key={n} type="supporting" color="secondary">
                    {n}
                  </Text>
                ))}
                <VStack gap={3} as="ul" aria-label={c.heading}>
                  {fixes.map(renderItem)}
                </VStack>
                {other.length > 0 && (
                  <VStack gap={2}>
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <Text type="supporting" color="secondary">
                        {c.otherNotes(other.length)}
                      </Text>
                      <Button label={showOther ? c.hideOther : c.showOther} variant="ghost" size="sm" onClick={() => setShowOther((v) => !v)} />
                    </HStack>
                    {showOther && (
                      <VStack gap={3} as="ul" aria-label={c.otherNotes(other.length)}>
                        {other.map(renderItem)}
                      </VStack>
                    )}
                  </VStack>
                )}
                <HStack gap={2} wrap="wrap">
                  {kept > 0 && <Button label={c.save(kept)} variant="primary" onClick={() => save(stage.items)} />}
                  <Button label={c.startOver} variant="ghost" onClick={() => setStage({ kind: "pick" })} />
                  <Button label={c.cancel} variant="ghost" onClick={onClose} />
                </HStack>
              </>
            );
          })()}
      </VStack>
    </Card>
  );
}
