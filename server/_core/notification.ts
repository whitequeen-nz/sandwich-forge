import { ENV } from "./env";

export type NotificationPayload = {
  title: string;
  content: string;
};

/**
 * Sends a HITL notification to the owner.
 *
 * Self-hosted mode: uses Telegram bot if TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID are set.
 * Manus platform mode: uses Manus notification service (BUILT_IN_FORGE_API_URL).
 * Falls back to console.log if neither is configured — build continues, not blocked.
 */
export async function notifyOwner(
  payload: NotificationPayload,
  buildId?: number
): Promise<boolean> {
  const { title, content } = payload;

  // Build approve/reject links if buildId provided
  const baseUrl = process.env.APP_BASE_URL ?? `http://100.77.81.118:3000`;
  const approveUrl = buildId ? `${baseUrl}/api/hitl/approve?buildId=${buildId}&action=approve` : null;
  const rejectUrl = buildId ? `${baseUrl}/api/hitl/approve?buildId=${buildId}&action=reject` : null;

  const telegramMessage = [
    `🥪 *${title}*`,
    ``,
    content,
    approveUrl ? `\n✅ [Approve & Continue](${approveUrl})` : ``,
    rejectUrl ? `❌ [Reject Build](${rejectUrl})` : ``,
  ].filter(Boolean).join("\n");

  // ── Telegram (self-hosted) ────────────────────────────────────────────────
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (botToken && chatId) {
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${botToken}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: telegramMessage,
            parse_mode: "Markdown",
          }),
        }
      );
      if (res.ok) {
        console.log("[Notification] Telegram message sent");
        return true;
      }
      console.warn("[Notification] Telegram send failed:", res.status, await res.text());
      return false;
    } catch (err) {
      console.warn("[Notification] Telegram error:", err);
      return false;
    }
  }

  // ── Manus platform ────────────────────────────────────────────────────────
  if (ENV.forgeApiUrl && ENV.forgeApiKey) {
    try {
      const baseUrl = ENV.forgeApiUrl.endsWith("/") ? ENV.forgeApiUrl : `${ENV.forgeApiUrl}/`;
      const endpoint = new URL("webdevtoken.v1.WebDevService/SendNotification", baseUrl).toString();
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          accept: "application/json",
          authorization: `Bearer ${ENV.forgeApiKey}`,
          "content-type": "application/json",
          "connect-protocol-version": "1",
        },
        body: JSON.stringify({ title, content }),
      });
      return res.ok;
    } catch (err) {
      console.warn("[Notification] Manus notification error:", err);
      return false;
    }
  }

  // ── Fallback — self-hosted, no notification configured ────────────────────
  console.log(`[Notification] HITL gate reached — no notification service configured.`);
  console.log(`[Notification] ${telegramMessage}`);
  console.log(`[Notification] Set TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID in .env to receive Telegram alerts.`);
  return true;
}
