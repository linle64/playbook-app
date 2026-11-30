import "server-only";

/**
 * Sends one email through the Resend HTTP API. Returns false on any failure
 * (the sender just tries again next week). Never logs the address.
 */
export async function sendEmail(message: {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.REMINDER_EMAIL_FROM || "Playbook <noreply@send.mici64.com>";
  if (!apiKey) return false;
  try {
    const res = await fetch(process.env.RESEND_BASE_URL || "https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [message.to], subject: message.subject, text: message.text, html: message.html, headers: message.headers }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) console.warn(`resend failed: HTTP ${res.status}`);
    return res.ok;
  } catch (error) {
    console.warn(`resend failed: ${(error as Error).name}`);
    return false;
  }
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function reminderEmail(appUrl: string, unsubscribeLink: string, copy: { subject: string; body: string; cta: string; footer: string; unsubscribe: string }) {
  const text = `${copy.body}\n\n${copy.cta}: ${appUrl}\n\n--\n${copy.footer}\n${copy.unsubscribe}: ${unsubscribeLink}\n`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f1f1f1;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#1b1b1b">
<table role="presentation" width="100%" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:14px;padding:24px">
<tr><td style="font-size:18px;line-height:1.5">${escapeHtml(copy.body)}</td></tr>
<tr><td style="padding-top:20px"><a href="${escapeHtml(appUrl)}" style="display:inline-block;background:#0d9488;color:#000000;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">${escapeHtml(copy.cta)}</a></td></tr>
<tr><td style="padding-top:28px;font-size:13px;line-height:1.5;color:#555555">${escapeHtml(copy.footer)}<br><a href="${escapeHtml(unsubscribeLink)}" style="color:#555555">${escapeHtml(copy.unsubscribe)}</a></td></tr>
</table></body></html>`;
  return { subject: copy.subject, text, html };
}
