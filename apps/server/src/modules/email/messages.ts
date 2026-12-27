import type { Notice } from "./notice";

/** Names typed by people are cut at this many characters in subjects and texts. */
const MAX_NAME_CHARS = 200;
const clip = (value: string) => (value.length > MAX_NAME_CHARS ? value.slice(0, MAX_NAME_CHARS) : value);

const SIZE_UNITS = ["B", "KB", "MB", "GB", "TB"];
/** The size the way the app shows it: 1024 steps, one decimal at most. */
export function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1) return "0 B";
  let step = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), SIZE_UNITS.length - 1);
  let value = parseFloat((bytes / 1024 ** step).toFixed(1));
  // 1048575 bytes rounds to 1024 KB: that is 1 MB.
  if (value >= 1024 && step < SIZE_UNITS.length - 1) {
    step += 1;
    value = parseFloat((bytes / 1024 ** step).toFixed(1));
  }
  return `${value} ${SIZE_UNITS[step]}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A day the way a reader anywhere understands it, always three letters for the month: 18 Dec 2026 (UTC). */
const day = (date: Date) => `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;

/** What a share holds, for the mail to its recipients. */
export interface ShareFacts {
  files: number;
  bytes: number;
  expiration: Date | null;
}

/** The mails that are not about activity on a link, worded like the others: plain sentences, no app name in front. */

/** What an administrator gets after "Send a test email". */
export function testNotice(): Notice {
  return {
    subject: "Test email",
    kicker: "Settings",
    title: "Sending email works",
    text: "This is the test email you asked for on the settings page. Your mail server took it and it arrived.",
    footer: "You do not have to do anything.",
  };
}

export function passwordResetNotice(resetUrl: string): Notice {
  return {
    subject: "Reset your password",
    kicker: "Your account",
    title: "Reset your password",
    text: "Use the button below to choose a new password. This link will expire in 1 hour.",
    button: { label: "Reset password", url: resetUrl },
    footer: "If you did not ask for this, you can ignore this email. Your password stays as it is.",
  };
}

export function shareReceivedNotice(
  shareLink: string,
  rawShareName: string,
  rawSenderName: string,
  facts?: ShareFacts
): Notice {
  const shareName = clip(rawShareName);
  const senderName = clip(rawSenderName);
  const rows: Array<readonly [string, string]> = facts
    ? [
        ["Files", String(facts.files)],
        ["Size", formatSize(facts.bytes)],
        ...(facts.expiration ? ([["Until", day(facts.expiration)]] as const) : []),
      ]
    : [];
  return {
    subject: `Shared with you: ${shareName}`,
    kicker: "Files for you",
    title: `${senderName} shared files with you`,
    text: `\u201c${shareName}\u201d is ready to download.`,
    rows,
    button: { label: "Open the files", url: shareLink },
    footer: facts?.expiration
      ? "The link stops working after the end date, and it may have a view limit. If you did not expect this, you can ignore this email."
      : "This share may have a view limit, so open it soon. If you did not expect this, you can ignore this email.",
  };
}

export function filesReceivedNotice(
  rawReverseShareName: string,
  count: number,
  files: readonly string[],
  rawUploaderName: string,
  filesUrl?: string
): Notice {
  const reverseShareName = clip(rawReverseShareName);
  const uploaderName = clip(rawUploaderName);
  return {
    subject: `New files received: ${reverseShareName}`,
    kicker: "Receive link",
    title: count === 1 ? "A file was uploaded" : `${count} files were uploaded`,
    text: `${uploaderName} uploaded ${count === 1 ? "a file" : `${count} files`} to your receive link \u201c${reverseShareName}\u201d.`,
    rows: files.map((file) => ["File", clip(file)] as const),
    ...(filesUrl ? { button: { label: "Open received files", url: filesUrl } } : {}),
    footer: "You can open and manage these files in your dashboard.",
  };
}

export function infectedFileNotice(
  rawFileName: string,
  rawFinding: string,
  where: "your files" | "a receive link",
  filesUrl: string
): Notice {
  const fileName = clip(rawFileName);
  const finding = clip(rawFinding);
  return {
    subject: `File blocked: ${fileName}`,
    kicker: "Virus scan",
    title: "A file was blocked",
    text: `The virus scan found something in \u201c${fileName}\u201d in ${where}. Nobody can download it. You can delete it.`,
    rows: [
      ["File", fileName],
      ["Found", finding],
    ],
    button: { label: "Open your files", url: filesUrl },
    footer: "Do not open the file on a computer you care about. Delete it from your files.",
  };
}

const NAMES_IN_NOTICE = 5;

/** One notice for what a scan run found: the plain notice for one file, else a count and the first names. */
export function infectedFilesNotice(
  files: ReadonlyArray<{ name: string; finding: string; where: "your files" | "a receive link" }>,
  filesUrl: string
): Notice {
  if (files.length === 1) return infectedFileNotice(files[0].name, files[0].finding, files[0].where, filesUrl);
  const rows: Array<readonly [string, string]> = files
    .slice(0, NAMES_IN_NOTICE)
    .map((file) => ["File", `${clip(file.name)}: ${clip(file.finding)}`] as const);
  const more = files.length - NAMES_IN_NOTICE;
  if (more > 0) rows.push(["More", `and ${more} others`] as const);
  return {
    subject: `${files.length} files blocked`,
    kicker: "Virus scan",
    title: "Files were blocked",
    text: `The virus scan found something in ${files.length} files. Nobody can download them. You can delete them.`,
    rows,
    button: { label: "Open your files", url: filesUrl },
    footer: "Do not open these files on a computer you care about. Delete them from your files.",
  };
}
