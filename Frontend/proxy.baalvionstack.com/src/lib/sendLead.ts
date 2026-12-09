// Sends an enquiry to the platform's public lead endpoint, which emails the team. The recipient is
// fixed server-side by the `site` value. Throws unless the message was accepted.
const LEAD_URL = "https://api.baalvion.com/v1/public/lead";

export async function sendLead(
  fields: Record<string, string>,
  message: string,
  website = "",
): Promise<void> {
  const res = await fetch(LEAD_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      site: "proxy-enterprise",
      fields: Object.entries(fields)
        .filter(([, v]) => v.trim())
        .map(([k, v]) => ({ k, v: v.trim() })),
      message: message.trim() || undefined,
      website,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`lead endpoint returned ${res.status}`);
}
