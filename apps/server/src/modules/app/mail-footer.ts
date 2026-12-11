/** The line an installation puts under every email. Plain text on one line, short enough to read. */
export const MAIL_FOOTER_MAX = 200;
export const MAIL_FOOTER_KEY = "appMailFooter";

/** Throws when the footer line would not fit the mail: too long, or a line break or control character in it. */
export function assertMailFooter(value: string): void {
  if (value.length > MAIL_FOOTER_MAX) throw new Error(`The footer line is at most ${MAIL_FOOTER_MAX} characters`);
  if (/\p{Cc}/u.test(value)) throw new Error("The footer line is one line of plain text");
}

export function assertMailFooterSettings(updates: ReadonlyArray<{ key: string; value: string }>): void {
  updates.filter((update) => update.key === MAIL_FOOTER_KEY).forEach((update) => assertMailFooter(update.value));
}
