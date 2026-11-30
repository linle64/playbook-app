"use client";

import { useEffect, useState } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Button } from "@astryxdesign/core/Button";
import { IconLine } from "./IconLine";
import { CheckIcon } from "@heroicons/react/24/outline";
import { useCopy } from "@/lib/i18n/client";
import { isEmail } from "@/lib/auth/email";
import { joinProWaitlist, proClicked } from "@/app/actions/growth";

/**
 * Fake-door test for willingness to pay: describes Pro, takes an email, takes
 * no money. Opening it counts as pro_click; leaving an email as pro_email.
 */
export function ProPanel({ email, onClose }: { email: string | null; onClose: () => void }) {
  const copy = useCopy();
  const [value, setValue] = useState(email ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isJoined, setIsJoined] = useState(false);

  useEffect(() => {
    void proClicked();
  }, []);

  const submit = async () => {
    const trimmed = value.trim();
    if (!isEmail(trimmed)) {
      setError(copy.errors.invalidEmail);
      return;
    }
    setIsBusy(true);
    const result = await joinProWaitlist(trimmed);
    setIsBusy(false);
    if (!result.ok) {
      setError(result.message ?? copy.errors.generic);
      return;
    }
    setIsJoined(true);
  };

  return (
    <Card padding={4}>
      <VStack gap={4}>
        <VStack gap={1}>
          <Heading level={2}>{copy.pro.heading}</Heading>
          <Text weight="semibold" color="accent">
            {copy.pro.price}
          </Text>
        </VStack>
        <VStack gap={1}>
          <Text>{copy.pro.intro}</Text>
          <VStack gap={2} as="ul">
            {copy.pro.features.map((f) => (
              <IconLine key={f} icon={CheckIcon}>
                {f}
              </IconLine>
            ))}
          </VStack>
        </VStack>
        {isJoined ? (
          <Text weight="medium">{copy.pro.joined}</Text>
        ) : (
          <VStack gap={2}>
            <Text>{copy.pro.comingSoon}</Text>
            <TextInput
              type="email"
              label={copy.pro.emailLabel}
              value={value}
              onChange={(v) => {
                setValue(v);
                setError(null);
              }}
              onEnter={submit}
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              status={error ? { type: "error", message: error } : undefined}
            />
            <Button label={copy.pro.submit} variant="primary" onClick={submit} isLoading={isBusy} />
            <Text type="supporting" color="secondary">
              {copy.pro.noPayment}
            </Text>
          </VStack>
        )}
        <HStack>
          <Button label={copy.pro.close} variant="secondary" onClick={onClose} />
        </HStack>
      </VStack>
    </Card>
  );
}
