// The Gmail label Dapples files outreach threads under.
export const LABEL_NAME = "Dapples";
// Older accounts were set up before the rebrand and have this label instead.
const LEGACY_LABEL_NAME = "StayFind";

// Find the Dapples label, renaming a pre-rebrand "StayFind" label in place if that's
// all the user has (renaming keeps the label id, so existing threads and the stored
// gmail_accounts.label_id stay valid). Creates the label if neither exists.
export async function getOrCreateLabel(gmail) {
  const listRes = await gmail.users.labels.list({ userId: "me" });
  const labels = listRes.data.labels || [];

  const current = labels.find(l => l.name === LABEL_NAME);
  if (current) return current.id;

  const legacy = labels.find(l => l.name === LEGACY_LABEL_NAME);
  if (legacy) {
    try {
      await gmail.users.labels.patch({ userId: "me", id: legacy.id, requestBody: { name: LABEL_NAME } });
    } catch (e) {
      console.error("[gmail label] rename failed:", e.message);
    }
    return legacy.id;
  }

  const createRes = await gmail.users.labels.create({
    userId: "me",
    requestBody: { name: LABEL_NAME, labelListVisibility: "labelShow", messageListVisibility: "show" },
  });
  return createRes.data.id;
}
