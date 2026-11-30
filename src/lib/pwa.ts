"use client";

/** Browser capability checks for install + push. */

export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export type PushSupport = "supported" | "ios-needs-install" | "unsupported" | "not-configured";

export function pushSupport(): PushSupport {
  if (!VAPID_PUBLIC_KEY) return "not-configured";
  const hasApis = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  // iOS Safari only exposes web push to apps added to the Home Screen (iOS 16.4+).
  if (isIos() && !isStandalone()) return "ios-needs-install";
  return hasApis ? "supported" : "unsupported";
}

export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}
