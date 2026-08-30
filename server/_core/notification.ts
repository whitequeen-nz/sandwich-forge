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
export async function notifyOwner(payload: NotificationPayload): Promise<boolean> {
  const { title, content } = payload;
  const message = `🥪 *${title}*\n\n${content}`;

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
            text: message,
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
  // Don't throw — just log. Build continues.
  console.log(`[Notification] HITL gate reached — no notification service configured.`);
  console.log(`[Notification] Title: ${title}`);
  console.log(`[Notification] Content: ${content}`);
  console.log(`[Notification] Set TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID in .env to receive Telegram alerts.`);
  return true; // return true so build doesn't fail on missing notification
}
