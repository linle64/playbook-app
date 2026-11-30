"use client";

import { useState } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Button } from "@astryxdesign/core/Button";
import { useCopy } from "@/lib/i18n/client";

/** Digits only, Supabase codes are 6 digits by default (up to 10 if configured). */
export function normalizeCode(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 10);
}

/**
 * Second step after "we emailed you": type the code instead of opening the
 * link. Works whatever browser or mail app the email lands in.
 */
export function CodeStep({
  onVerify,
  onResend,
  onChangeEmail,
}: {
  /** Resolves true on success. */
  onVerify: (code: string) => Promise<boolean>;
  onResend: () => Promise<void>;
  onChangeEmail: () => void;
}) {
  const copy = useCopy();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const verify = async () => {
    if (code.length < 6 || isBusy) return;
    setIsBusy(true);
    const ok = await onVerify(code);
    setIsBusy(false);
    if (!ok) setError(copy.code.invalid);
  };

  return (
    <VStack gap={3}>
      <TextInput
        label={copy.code.label}
        description={copy.code.description}
        value={code}
        onChange={(v) => {
          setCode(normalizeCode(v));
          setError(null);
        }}
        onEnter={verify}
        inputMode="numeric"
        autoComplete="one-time-code"
        enterKeyHint="go"
        size="lg"
        hasAutoFocus
        status={error ? { type: "error", message: error } : undefined}
      />
      <Button label={copy.code.verify} variant="primary" size="lg" onClick={verify} isLoading={isBusy} isDisabled={code.length < 6} />
      <HStack gap={2} wrap="wrap">
        <Button label={copy.code.resend} variant="ghost" size="sm" clickAction={onResend} />
        <Button label={copy.code.otherEmail} variant="ghost" size="sm" onClick={onChangeEmail} />
      </HStack>
    </VStack>
  );
}
