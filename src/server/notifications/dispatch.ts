export interface NotificationMessage {
  to: string;
  body: string;
  channel: "sms" | "whatsapp";
}

/**
 * Dispatches parent/staff notifications (SMS or WhatsApp).
 * WhatsApp uses a clean stub until a WhatsApp Business number/API is connected.
 */
export async function dispatchNotification(msg: NotificationMessage): Promise<void> {
  const isProd = process.env.NODE_ENV === "production" || process.env.APP_ENV === "production";

  if (!isProd) {
    console.info(`[DEV ${msg.channel.toUpperCase()}] To ${msg.to}: ${msg.body}`);
    return;
  }

  if (msg.channel === "whatsapp") {
    const waToken = process.env.WHATSAPP_API_TOKEN;
    const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!waToken || !waPhoneId) {
      // Fallback to SMS if WhatsApp Business isn't wired yet
      return dispatchNotification({ ...msg, channel: "sms" });
    }
    const res = await fetch(`https://graph.facebook.com/v21.0/${waPhoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${waToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: msg.to.replace(/^\+/, ""),
        type: "text",
        text: { body: msg.body },
      }),
    });
    if (!res.ok) {
      throw new Error(`WhatsApp API failed with status ${res.status}`);
    }
    return;
  }

  const termiiKey = process.env.TERMII_API_KEY;
  if (!termiiKey) {
    throw new Error("TERMII_API_KEY is not configured for production SMS.");
  }

  const res = await fetch("https://api.ng.termii.com/api/sms/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      to: msg.to.replace(/^\+/, ""),
      from: process.env.TERMII_SENDER_ID || "EduFlows",
      sms: msg.body,
      type: "plain",
      channel: "dnd",
      api_key: termiiKey,
    }),
  });

  if (!res.ok) {
    throw new Error(`Termii SMS failed with status ${res.status}`);
  }
}

export function formatAbsentAlertMessage(payload: Record<string, unknown>): {
  to: string;
  body: string;
} {
  const studentName = String(payload.studentName ?? "Your child");
  const date = String(payload.attendanceDate ?? "today");
  const to = String(payload.guardianPhone ?? "");
  return {
    to,
    body: `EduFlows Alert: ${studentName} was marked absent on ${date}. Please contact the school if unexpected.`,
  };
}
