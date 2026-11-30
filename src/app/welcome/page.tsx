import type { Metadata } from "next";
import { WelcomeContent } from "./WelcomeContent";
import { welcomeMetadata } from "@/lib/i18n/welcome-metadata";

export const metadata: Metadata = welcomeMetadata("en");

/** English landing page. /zh/welcome and /ja/welcome render the same component in their language. */
export default function WelcomePage() {
  return <WelcomeContent />;
}
