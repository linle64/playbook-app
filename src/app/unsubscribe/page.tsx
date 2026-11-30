import { Suspense } from "react";
import type { Metadata } from "next";
import { UnsubscribeForm } from "./UnsubscribeForm";
import { getServerCopy } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getServerCopy();
  return { title: `${copy.reminder.unsubscribeHeading} · ${copy.appName}`, robots: { index: false } };
}

export default function UnsubscribePage() {
  return (
    <Suspense>
      <UnsubscribeForm />
    </Suspense>
  );
}
