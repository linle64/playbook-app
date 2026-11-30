"use client";

import { useEffect, useState } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Button } from "@astryxdesign/core/Button";
import { Banner } from "@astryxdesign/core/Banner";
import { Divider } from "@astryxdesign/core/Divider";
import { useCopy, useFormatDate } from "@/lib/i18n/client";
import { createAgentToken, listAgentTokens, revokeAgentToken, type AgentToken } from "@/app/actions/agent";

type Props = {
  /** Confirmed email on the account, or null for anonymous users. */
  email: string | null;
  onAddEmail: () => void;
  onClose: () => void;
  onToast: (body: string, isError?: boolean) => void;
};

/** Create (shown once), list and revoke MCP tokens for personal agents. */
export function AgentPanel({ email, onAddEmail, onClose, onToast }: Props) {
  const copy = useCopy();
  const formatDate = useFormatDate();
  const [tokens, setTokens] = useState<AgentToken[] | null>(null);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const endpoint = typeof window === "undefined" ? "/api/mcp" : `${window.location.origin}/api/mcp`;

  useEffect(() => {
    if (!email) return;
    void listAgentTokens().then((r) => (r.ok ? setTokens(r.data) : onToast(copy.errors.generic, true)));
  }, [email, onToast, copy.errors.generic]);

  const create = async () => {
    setIsBusy(true);
    const result = await createAgentToken(name || "Agent");
    setIsBusy(false);
    if (!result.ok) return onToast(result.message ?? copy.errors.generic, true);
    setFresh(result.data.token);
    setIsCopied(false);
    setName("");
    setTokens((list) => [result.data.record, ...(list ?? [])]);
  };

  const copyToken = async () => {
    if (!fresh) return;
    try {
      await navigator.clipboard.writeText(fresh);
      setIsCopied(true);
    } catch {
      onToast(copy.errors.generic, true);
    }
  };

  const revoke = async (id: string) => {
    const result = await revokeAgentToken(id);
    if (!result.ok) return onToast(copy.errors.generic, true);
    setTokens((list) => list?.map((t) => (t.id === id ? { ...t, revoked_at: new Date().toISOString() } : t)) ?? null);
    onToast(copy.agent.revokedToast);
  };

  return (
    <Card padding={4}>
      <VStack gap={4}>
        <VStack gap={1}>
          <Heading level={2}>{copy.agent.heading}</Heading>
          <Text type="supporting" color="secondary">
            {copy.agent.description}
          </Text>
        </VStack>

        {!email ? (
          <VStack gap={2} hAlign="start">
            <Text>{copy.agent.needsAccount}</Text>
            <Button label={copy.agent.addEmail} variant="secondary" onClick={onAddEmail} />
          </VStack>
        ) : (
          <>
            <Banner status="warning" title={copy.agent.warning} />
            <VStack gap={1}>
              <Text type="label" color="secondary">
                {copy.agent.endpointLabel}
              </Text>
              <Text type="code" wordBreak="break-all">
                {endpoint}
              </Text>
            </VStack>

            {fresh ? (
              <Card variant="teal" padding={4}>
                <VStack gap={2}>
                  <Text weight="semibold">{copy.agent.newTokenHeading}</Text>
                  <Text type="code" wordBreak="break-all">
                    {fresh}
                  </Text>
                  <Text type="supporting">{copy.agent.newTokenNote}</Text>
                  <HStack gap={2} wrap="wrap">
                    <Button label={isCopied ? copy.agent.copied : copy.agent.copy} variant="primary" onClick={copyToken} />
                    <Button label={copy.agent.done} variant="secondary" onClick={() => setFresh(null)} />
                  </HStack>
                </VStack>
              </Card>
            ) : (
              <VStack gap={2}>
                <TextInput
                  label={copy.agent.nameLabel}
                  value={name}
                  onChange={setName}
                  placeholder={copy.agent.namePlaceholder}
                  onEnter={create}
                  htmlName="agent-name"
                />
                <HStack>
                  <Button label={copy.agent.create} variant="primary" onClick={create} isLoading={isBusy} />
                </HStack>
              </VStack>
            )}

            <Divider />
            <VStack gap={2}>
              <Text weight="semibold">{copy.agent.listHeading}</Text>
              {tokens?.length === 0 && <Text color="secondary">{copy.agent.none}</Text>}
              <VStack gap={2} as="ul" aria-label={copy.agent.listHeading}>
                {tokens?.map((t) => (
                  <HStack key={t.id} as="li" gap={2} hAlign="between" vAlign="center" wrap="wrap">
                    <VStack gap={0}>
                      <Text weight="medium">{t.name}</Text>
                      <Text type="supporting" color="secondary">
                        {`${t.prefix}… · ${t.revoked_at ? copy.agent.revoked : t.last_used_at ? copy.agent.lastUsed(formatDate(t.last_used_at)) : copy.agent.neverUsed}`}
                      </Text>
                    </VStack>
                    {!t.revoked_at && <Button label={copy.agent.revoke} variant="ghost" size="sm" onClick={() => revoke(t.id)} />}
                  </HStack>
                ))}
              </VStack>
            </VStack>
          </>
        )}

        <HStack>
          <Button label={copy.agent.close} variant="secondary" onClick={onClose} />
        </HStack>
      </VStack>
    </Card>
  );
}
