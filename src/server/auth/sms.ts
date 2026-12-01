export interface SmsSender {
  sendOtp(phoneNumber: string, code: string): Promise<void>;
}

/**
 * Thin SMS gateway abstraction.
 * In development/test, logs OTP to console.
 * In production, plug in Termii / Africa's Talking via env vars.
 */
export async function sendOtpSms(phoneNumber: string, code: string): Promise<void> {
  if (process.env.NODE_ENV !== "production" && process.env.APP_ENV !== "production") {
    console.info(`[DEV OTP] To ${phoneNumber}: ${code}`);
    return;
  }

  const termiiKey = process.env.TERMII_API_KEY;
  if (!termiiKey) {
    throw new Error("SMS provider is not configured for production.");
  }

  const response = await fetch("https://api.ng.termii.com/api/sms/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      to: phoneNumber.replace(/^\+/, ""),
      from: process.env.TERMII_SENDER_ID || "EduFlows",
      sms: `Your EduFlows login code is ${code}. Expires in 5 minutes.`,
      type: "plain",
      channel: "dnd",
      api_key: termiiKey,
    }),
  });

  if (!response.ok) {
    throw new Error(`SMS provider failed with status ${response.status}`);
  }
}
