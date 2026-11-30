"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { VStack } from "@astryxdesign/core/VStack";
import { Center } from "@astryxdesign/core/Center";
import { Text } from "@astryxdesign/core/Text";
import { Heading } from "@astryxdesign/core/Heading";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Icon } from "@astryxdesign/core/Icon";
import { Banner } from "@astryxdesign/core/Banner";
import { Link } from "@astryxdesign/core/Link";
import { BookOpenIcon } from "@heroicons/react/24/outline";
import { useCopy } from "@/lib/i18n/client";
import { isEmail } from "@/lib/auth/email";
import { useSession } from "@/lib/auth/use-session";
import { useTurnstile } from "@/lib/auth/use-turnstile";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { CodeStep } from "@/components/CodeStep";

export function LoginForm() {
  const copy = useCopy();
  const session = useSession({ createAnonymous: false });
  const { mountChallenge, getToken: getCaptchaToken } = useTurnstile();
  const linkFailed = useSearchParams().get("error") === "link";
  const [email, setEmail] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const send = async () => {
    const value = (sentTo ?? email).trim();
    if (!isEmail(value)) {
      setError(copy.errors.invalidEmail);
      return;
    }
    setError(null);
    setIsSending(true);
    const captchaToken = await getCaptchaToken();
    const { error: authError } = await getBrowserSupabase().auth.signInWithOtp({
      email: value,
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm`, ...(captchaToken ? { captchaToken } : {}) },
    });
    setIsSending(false);
    if (authError) {
      setError(authError.status === 429 ? copy.errors.rateLimited : copy.errors.generic);
      return;
    }
    setSentTo(value);
  };

  return (
    <Center role="main" axis="both" padding={6} minHeight="100dvh">
      <VStack gap={4} hAlign="center" width="100%" maxWidth={400}>
        <VStack gap={2} hAlign="center">
          <Icon icon={BookOpenIcon} size="lg" color="accent" />
          <Text type="body" weight="bold" size="lg">
            {copy.appName}
          </Text>
        </VStack>
        <Card padding={6} width="100%">
          <VStack gap={4} hAlign="stretch">
            <VStack gap={1} hAlign="center">
              <Heading level={1}>{copy.login.heading}</Heading>
              <Text type="body" color="secondary" size="sm" justify="center">
                {copy.login.description}
              </Text>
            </VStack>
            {linkFailed && <Banner status="error" title={copy.errors.authLink} />}
            {/* Turnstile challenge box, shown only when Cloudflare asks for one. */}
            <VStack ref={mountChallenge} hAlign="center" />
            {session.status === "ready" && session.isAnonymous && (
              <Banner status="warning" title={copy.login.anonymousWarning} />
            )}
            {sentTo ? (
              <>
                <Banner status="success" title={copy.login.sent(sentTo)} />
                <CodeStep
                  onVerify={async (code) => {
                    const { error: verifyError } = await getBrowserSupabase().auth.verifyOtp({
                      email: sentTo,
                      token: code,
                      type: "email",
                    });
                    if (verifyError) return false;
                    // Full reload: the app picks up the new session from cookies.
                    window.location.replace("/");
                    return true;
                  }}
                  onResend={send}
                  onChangeEmail={() => setSentTo(null)}
                />
              </>
            ) : (
              <>
                <TextInput
                  type="email"
                  label={copy.login.emailLabel}
                  value={email}
                  onChange={setEmail}
                  onEnter={send}
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  size="lg"
                  hasAutoFocus
                  status={error ? { type: "error", message: error } : undefined}
                />
                <Button label={copy.login.submit} variant="primary" size="lg" isLoading={isSending} onClick={send} />
              </>
            )}
          </VStack>
        </Card>
        <Link href="/">{copy.login.back}</Link>
      </VStack>
    </Center>
  );
}
