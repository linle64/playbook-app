"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { VStack } from "@astryxdesign/core/VStack";
import { Center } from "@astryxdesign/core/Center";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { Icon } from "@astryxdesign/core/Icon";
import { Link } from "@astryxdesign/core/Link";
import { BookOpenIcon } from "@heroicons/react/24/outline";
import { useCopy } from "@/lib/i18n/client";

/** Asks before turning anything off, so link scanners never unsubscribe anyone. */
export function UnsubscribeForm() {
  const copy = useCopy();
  const search = useSearchParams();
  const [state, setState] = useState<"ask" | "done" | "invalid">("ask");
  const [isBusy, setIsBusy] = useState(false);

  const submit = async () => {
    setIsBusy(true);
    const qs = new URLSearchParams({ u: search.get("u") ?? "", t: search.get("t") ?? "" });
    const res = await fetch(`/api/reminders/unsubscribe?${qs}`, { method: "POST" }).catch(() => null);
    setIsBusy(false);
    setState(res?.ok ? "done" : "invalid");
  };

  return (
    <Center role="main" axis="both" padding={6} minHeight="100dvh">
      <VStack gap={4} hAlign="center" width="100%" maxWidth={400}>
        <Icon icon={BookOpenIcon} size="lg" color="accent" />
        <Card padding={6} width="100%">
          <VStack gap={4}>
            <Heading level={1}>{copy.reminder.unsubscribeHeading}</Heading>
            {state === "ask" && (
              <Button label={copy.reminder.unsubscribeButton} variant="primary" size="lg" isLoading={isBusy} onClick={submit} />
            )}
            {state === "done" && <Text>{copy.reminder.unsubscribeDone}</Text>}
            {state === "invalid" && <Text>{copy.reminder.unsubscribeInvalid}</Text>}
          </VStack>
        </Card>
        <Link href="/">{copy.login.back}</Link>
      </VStack>
    </Center>
  );
}
