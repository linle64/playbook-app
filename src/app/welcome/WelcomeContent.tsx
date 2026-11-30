"use client";

import { Layout, LayoutContent, LayoutHeader } from "@astryxdesign/core/Layout";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Icon } from "@astryxdesign/core/Icon";
import { Token } from "@astryxdesign/core/Token";
import { Divider } from "@astryxdesign/core/Divider";
import { List, ListItem } from "@astryxdesign/core/List";
import { IconLine } from "@/components/IconLine";
import {
  ArrowDownTrayIcon,
  BellIcon,
  BookOpenIcon,
  CheckIcon,
  DevicePhoneMobileIcon,
  LightBulbIcon,
  PencilSquareIcon,
} from "@heroicons/react/24/outline";
import { useCopy } from "@/lib/i18n/client";


/** Static landing page for the G2 validation posts. Links into the app; collects nothing itself. */
export function WelcomeContent() {
  const copy = useCopy();
  const w = copy.welcome;
  return (
    <Layout
      height="auto"
      contentWidth={720}
      padding={4}
      header={
        <LayoutHeader>
          <HStack gap={2} hAlign="between" vAlign="center">
            <HStack gap={2} vAlign="center">
              <Icon icon={BookOpenIcon} size="md" color="accent" />
              <Text type="large" weight="bold">
                {copy.appName}
              </Text>
            </HStack>
            <Button label={w.open} href="/" variant="secondary" size="sm" />
          </HStack>
        </LayoutHeader>
      }
      content={
        <LayoutContent role="main">
          <VStack gap={10} paddingBlock={6}>
            {/* Hero */}
            <VStack gap={4}>
              <Heading level={1} type="display-2" textWrap="balance">
                {w.title}
              </Heading>
              <Text type="large" color="secondary" as="p" display="block" textWrap="pretty">
                {w.subtitle}
              </Text>
              <VStack gap={1} hAlign="start">
                <Button label={w.cta} href="/" variant="primary" size="lg" />
                <Text type="supporting" color="secondary">
                  {w.ctaNote}
                </Text>
              </VStack>
            </VStack>

            {/* The moment, drawn with the app's real components */}
            <VStack gap={3} as="section" aria-labelledby="demo-heading">
              <Heading level={2} id="demo-heading">
                {w.demoHeading}
              </Heading>
              <Card padding={4}>
                <VStack gap={1}>
                  <Text type="label" color="secondary">
                    {w.demoTyped}
                  </Text>
                  <Text type="large">{w.demoQuery}</Text>
                </VStack>
              </Card>
              <Card variant="teal" padding={4}>
                <VStack gap={2}>
                  <HStack gap={2} vAlign="center">
                    <Icon icon={LightBulbIcon} size="md" color="accent" />
                    <Heading level={3}>{copy.match.strongHeading}</Heading>
                  </HStack>
                  <Text weight="semibold">{w.demoProblem}</Text>
                  <Text>{w.demoSolution}</Text>
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <Text type="supporting" color="secondary">
                      {w.demoDate}
                    </Text>
                    <Token label="wifi" size="sm" color="teal" />
                  </HStack>
                </VStack>
              </Card>
              <Text type="supporting" color="secondary">
                {w.demoCaption}
              </Text>
            </VStack>

            {/* How it works */}
            <VStack gap={3} as="section" aria-labelledby="how-heading">
              <Heading level={2} id="how-heading">
                {w.howHeading}
              </Heading>
              <List density="spacious" listStyle="decimal">
                {w.steps.map((step) => (
                  <ListItem key={step.title} label={<Text weight="semibold">{step.title}</Text>} description={<Text color="secondary">{step.body}</Text>} />
                ))}
              </List>
            </VStack>

            {/* Who it's for */}
            <VStack gap={3} as="section" aria-labelledby="who-heading">
              <Heading level={2} id="who-heading">
                {w.whoHeading}
              </Heading>
              <Text as="p" display="block" textWrap="pretty">
                {w.whoBody}
              </Text>
              <VStack gap={2} as="ul">
                {[
                  { icon: PencilSquareIcon, text: w.features[0] },
                  { icon: BellIcon, text: w.features[1] },
                  { icon: DevicePhoneMobileIcon, text: w.features[2] },
                  { icon: ArrowDownTrayIcon, text: w.features[3] },
                ].map((f) => (
                  <IconLine key={f.text} icon={f.icon}>
                    {f.text}
                  </IconLine>
                ))}
              </VStack>
            </VStack>

            {/* For people leaving Mem */}
            <VStack gap={2} as="section" aria-labelledby="mem-heading">
              <Heading level={2} id="mem-heading">
                {w.memHeading}
              </Heading>
              <Text as="p" display="block" textWrap="pretty">
                {w.memBody}
              </Text>
              <HStack>
                <Button label={w.memCta} href="/?import=mem" variant="secondary" />
              </HStack>
            </VStack>

            <Divider />

            {/* Pricing */}
            <VStack gap={3} as="section" aria-labelledby="price-heading">
              <Heading level={2} id="price-heading">
                {w.priceHeading}
              </Heading>
              <Card padding={4}>
                <VStack gap={2}>
                  <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                    <Text weight="semibold">{w.freeName}</Text>
                    <Text weight="semibold">{w.freePrice}</Text>
                  </HStack>
                  <Text color="secondary">{w.freeBody}</Text>
                </VStack>
              </Card>
              <Card padding={4}>
                <VStack gap={2}>
                  <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                    <Text weight="semibold">{copy.pro.heading}</Text>
                    <Text weight="semibold" color="accent">
                      {copy.pro.price}
                    </Text>
                  </HStack>
                  <VStack gap={2} as="ul">
                    {copy.pro.features.map((f) => (
                      <IconLine key={f} icon={CheckIcon}>
                        {f}
                      </IconLine>
                    ))}
                  </VStack>
                  <HStack>
                    <Button label={w.proCta} href="/?pro=1" variant="secondary" />
                  </HStack>
                </VStack>
              </Card>
            </VStack>

            {/* Closing CTA + privacy */}
            <VStack gap={3} hAlign="center">
              <Button label={w.cta} href="/" variant="primary" size="lg" />
              <Text type="supporting" color="secondary" justify="center" display="block">
                {copy.privacy}
              </Text>
            </VStack>
          </VStack>
        </LayoutContent>
      }
    />
  );
}
