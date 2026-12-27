import type { NotifyRecipients200 } from "@/http/endpoints/shares/types";

/** The numbers and names for "some mails did not go out", or null when every mail went out. */
export function notSentTo(
  answer: Pick<NotifyRecipients200, "notifiedRecipients" | "failedRecipients">
): { sent: number; failed: number; emails: string } | null {
  const failed = answer.failedRecipients ?? [];
  if (failed.length === 0) return null;
  return { sent: answer.notifiedRecipients.length, failed: failed.length, emails: failed.join(", ") };
}
