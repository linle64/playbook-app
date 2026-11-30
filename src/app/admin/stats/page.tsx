"use client";

import { useEffect, useState } from "react";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Token } from "@astryxdesign/core/Token";
import { Divider } from "@astryxdesign/core/Divider";
import { Spinner } from "@astryxdesign/core/Spinner";
import { gates, verdict, type Stats } from "@/lib/stats";

/** G2 validation dashboard. The proxy already returns 404 to non-admins. */
export default function AdminStatsPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/stats", { cache: "no-store" })
      .then(async (r) => (r.ok ? setStats(await r.json()) : setError(`HTTP ${r.status}`)))
      .catch(() => setError("offline"));
  }, []);

  if (error) return <Text>{error}</Text>;
  if (!stats) return <Spinner label="Loading" />;

  const g = gates(stats);
  const weeks = [...new Set(stats.weekly.map((w) => w.week))].sort().reverse();

  return (
    <Layout height="auto" contentWidth={720} padding={4}>
      <LayoutContent role="main">
        <VStack gap={6} paddingBlock={4}>
          <VStack gap={1}>
            <Heading level={1}>G2 validation</Heading>
            <Text type="supporting" color="secondary">
              {`Updated ${new Date(stats.generated_at).toLocaleString("en-US")}. Two of four gates met = continue to G2.5.`}
            </Text>
          </VStack>

          <Card padding={4} variant={verdict(g) === "continue" ? "teal" : "default"}>
            <VStack gap={3}>
              <Text weight="semibold">{`Verdict so far: ${verdict(g)} (${g.filter((x) => x.met).length}/4 gates met)`}</Text>
              {g.map((x) => (
                <HStack key={x.label} gap={2} hAlign="between" vAlign="center" wrap="wrap">
                  <Text>{x.label}</Text>
                  <HStack gap={2} vAlign="center">
                    <Text weight="semibold" hasTabularNumbers>
                      {x.value}
                    </Text>
                    <Token label={`${x.met ? "met" : "target"} ${x.target}`} size="sm" color={x.met ? "green" : "gray"} />
                  </HStack>
                </HStack>
              ))}
            </VStack>
          </Card>

          <VStack gap={2}>
            <Heading level={2}>Funnel</Heading>
            {[
              ["Saved a first entry", stats.users_first_entry],
              ["Saw a \"You've solved this before\" card", stats.users_match_shown],
              ["Linked an email", stats.users_email_linked],
              ["Opened the Pro panel", stats.users_pro_click],
              ["\"Used it again\" taps (total)", stats.used_again_total],
            ].map(([label, n]) => (
              <HStack key={String(label)} gap={2} hAlign="between">
                <Text>{String(label)}</Text>
                <Text weight="semibold" hasTabularNumbers>
                  {String(n)}
                </Text>
              </HStack>
            ))}
          </VStack>

          {stats.sources && (
            <VStack gap={2}>
              <Heading level={2}>Outside the gates</Heading>
              <Text type="supporting" color="secondary">
                Entries saved by agents or imports. Not counted in the gates above, which only count what people type in the app.
              </Text>
              {Object.entries(stats.sources.entries_by_source).map(([source, n]) => (
                <HStack key={source} gap={2} hAlign="between">
                  <Text>{`Entries from ${source}`}</Text>
                  <Text weight="semibold" hasTabularNumbers>
                    {String(n)}
                  </Text>
                </HStack>
              ))}
              <HStack gap={2} hAlign="between">
                <Text>People with a connected agent</Text>
                <Text weight="semibold" hasTabularNumbers>
                  {String(stats.sources.agent_users)}
                </Text>
              </HStack>
            </VStack>
          )}

          <VStack gap={2}>
            <Heading level={2}>Free-tier degradation</Heading>
            <Text type="supporting" color="secondary">
              User-days where the AI split or the semantic search fell back. If these climb, the gates above read low.
            </Text>
            <HStack gap={2} hAlign="between">
              <Text>AI split fell back</Text>
              <Text weight="semibold" hasTabularNumbers>
                {String(stats.ai_fallback_user_days)}
              </Text>
            </HStack>
            <HStack gap={2} hAlign="between">
              <Text>Search fell back to keywords</Text>
              <Text weight="semibold" hasTabularNumbers>
                {String(stats.search_fallback_user_days)}
              </Text>
            </HStack>
          </VStack>

          <Divider />

          <VStack gap={3}>
            <Heading level={2}>By week (distinct users)</Heading>
            {weeks.length === 0 && <Text color="secondary">No events yet.</Text>}
            {weeks.map((week) => (
              <VStack key={week} gap={1}>
                <Text weight="semibold">{`Week of ${week}`}</Text>
                <HStack gap={1} wrap="wrap">
                  {stats.weekly
                    .filter((w) => w.week === week)
                    .map((w) => (
                      <Token key={w.name} label={`${w.name}: ${w.actors}`} size="sm" />
                    ))}
                </HStack>
              </VStack>
            ))}
          </VStack>
        </VStack>
      </LayoutContent>
    </Layout>
  );
}
