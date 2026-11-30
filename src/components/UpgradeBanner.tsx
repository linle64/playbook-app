"use client";

import { useState } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { Banner } from "@astryxdesign/core/Banner";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Button } from "@astryxdesign/core/Button";
import { useCopy } from "@/lib/i18n/client";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { isEmail } from "@/lib/auth/email";
import { CodeStep } from "./CodeStep";

/**
 * Turns the anonymous account into a permanent one by attaching an email.
 * The user id stays the same, so every entry stays where it is.
 */
export function UpgradeBanner({ onDismiss, onLinked }: { onDismiss?: () => void; onLinked?: () => void }) {
  const copy = useCopy();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isLinked, setIsLinked] = useState(false);

  const send = async () => {
    const value = (sentTo ?? email).trim();
    if (!isEmail(value)) {
      setError(copy.errors.invalidEmail);
      return;
    }
    setError(null);
    setIsSending(true);
    const { error: authError } = await getBrowserSupabase().auth.updateUser(
      { email: value },
      { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    );
    setIsSending(false);
    if (authError) {
      setError(authError.status === 429 ? copy.errors.rateLimited : copy.errors.generic);
      return;
    }
    setSentTo(value);
  };

  return (
    <Banner
      status={isLinked || sentTo ? "success" : "info"}
      title={copy.upgrade.title}
      description={isLinked ? copy.code.linked : sentTo ? copy.upgrade.sent(sentTo) : copy.upgrade.description}
      isDismissable={Boolean(onDismiss)}
      dismissLabel={copy.upgrade.dismiss}
      onDismiss={onDismiss}
      collapsible={false}
    >
      {sentTo && !isLinked && (
        <VStack gap={2} padding={3}>
          <CodeStep
            onVerify={async (code) => {
              // Same user id, now with a confirmed email: every entry stays.
              const { error: verifyError } = await getBrowserSupabase().auth.verifyOtp({
                email: sentTo,
                token: code,
                type: "email_change",
              });
              if (verifyError) return false;
              setIsLinked(true);
              onLinked?.();
              return true;
            }}
            onResend={send}
            onChangeEmail={() => setSentTo(null)}
          />
        </VStack>
      )}
      {!sentTo && (
        <VStack gap={2} padding={3}>
          <TextInput
            type="email"
            label={copy.upgrade.emailLabel}
            value={email}
            onChange={setEmail}
            onEnter={send}
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            status={error ? { type: "error", message: error } : undefined}
          />
          <Button label={copy.upgrade.submit} variant="primary" onClick={send} isLoading={isSending} />
        </VStack>
      )}
    </Banner>
  );
}
