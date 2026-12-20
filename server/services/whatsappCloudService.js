import axios from "axios";

export async function sendWhatsAppMessage(to, message) {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  if (phoneNumberId && accessToken && to) {
    const recipient = String(to).replace(/\D/g, "");
    if (!recipient) throw new Error("A valid WhatsApp recipient number is required.");
    await axios.post(
      `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`,
      { messaging_product: "whatsapp", to: recipient, type: "text", text: { body: message } },
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    return { mode: "cloud", message: "WhatsApp message sent." };
  }
  console.info(`[ANA WhatsApp mock] To: ${to || process.env.MY_WHATSAPP_NUMBER || "(recipient not configured)"} | ${message}`);
  return { mode: "mock", message: "Credentials are not configured; reminder was written to the server log." };
}
