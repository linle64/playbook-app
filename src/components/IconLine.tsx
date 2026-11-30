"use client";

import type { ComponentType, SVGProps } from "react";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Text } from "@astryxdesign/core/Text";

/** An icon and a sentence that wraps (list rows truncate long text on phones). */
export function IconLine({ icon, children }: { icon: ComponentType<SVGProps<SVGSVGElement>>; children: string }) {
  return (
    <HStack gap={2} vAlign="start" as="li">
      <Icon icon={icon} size="sm" color="accent" />
      <Text textWrap="pretty">{children}</Text>
    </HStack>
  );
}
