export const NO_MAIL_SENT = "No mail was sent: the mail server did not take any of them";

/** One mailbox, however it was typed: this is how two addresses are compared and how one is stored. */
export const recipientKey = (email: string) => email.trim().toLowerCase();

export const uniqueRecipients = (emails: string[]) => [...new Set(emails.map(recipientKey))];

/** The recipients to mail, each once, and the picked addresses that are not on the share. */
export function pickRecipients(
  stored: Array<{ email: string }>,
  picked?: string[]
): { mail: string[]; unknown: string[] } {
  const byKey = new Map(stored.map(({ email }) => [recipientKey(email), email]));
  if (!picked) return { mail: [...byKey.values()], unknown: [] };
  const keys = uniqueRecipients(picked);
  return {
    mail: keys.flatMap((key) => byKey.get(key) ?? []),
    unknown: keys.filter((key) => !byKey.has(key)),
  };
}
