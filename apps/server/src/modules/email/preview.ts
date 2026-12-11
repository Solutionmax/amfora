import { z } from "zod";

import { getCanonicalOrigin } from "../../shared/canonical-origin";
import { prisma } from "../../shared/prisma";
import { MAIL_FOOTER_MAX } from "../app/mail-footer";
import { mailShowsCredit } from "./credit";
import { mailLogo } from "./logo";
import { shareReceivedNotice } from "./messages";
import { noticeHtml } from "./notice";

/** The unsaved draft of the Customization page. Everything left out comes from the stored settings. */
export const MailPreviewSchema = z
  .object({
    appName: z.string().trim().min(1).max(60).optional(),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, "A colour like #0079d2")
      .optional(),
    footerLine: z
      .string()
      .max(MAIL_FOOTER_MAX)
      .refine((value) => !/\p{Cc}/u.test(value), "One line of plain text")
      .optional(),
    showCredit: z.boolean().optional(),
  })
  .strict();

export type MailPreviewInput = z.infer<typeof MailPreviewSchema>;

const SAMPLE = { share: "Q4 report", files: 3, bytes: 7_444_889, days: 7 };
const DAY_MS = 24 * 60 * 60 * 1000;
const STORED_KEYS = ["appName", "appPrimaryColor", "appLogo", "appHideCredit", "appBrandpack", "appMailFooter"];

/** The sample link is never opened, so a server without APP_URL still gets its preview. */
function sampleOrigin(): string {
  try {
    return getCanonicalOrigin();
  } catch {
    return "https://share.example.com";
  }
}

/**
 * A share mail as the installation sends it, drawn with the real template. A browser cannot show
 * the inline attachment a mail carries, so the logo goes in as a data address instead.
 */
export async function mailPreview(
  input: MailPreviewInput,
  senderName: string
): Promise<{ subject: string; html: string }> {
  const rows = await prisma.appConfig.findMany({ where: { key: { in: STORED_KEYS } } });
  const stored = new Map(rows.map((row) => [row.key, row.value]));
  const value = (key: string) => stored.get(key) ?? "";

  const logo = await mailLogo(value("appLogo"));
  const hideCredit = input.showCredit === undefined ? value("appHideCredit") : String(!input.showCredit);
  const notice = shareReceivedNotice(`${sampleOrigin()}/s/example`, SAMPLE.share, senderName, {
    files: SAMPLE.files,
    bytes: SAMPLE.bytes,
    expiration: new Date(Date.now() + SAMPLE.days * DAY_MS),
  });
  const html = noticeHtml(notice, {
    appName: input.appName ?? (value("appName") || "Amfora"),
    color: input.color ?? value("appPrimaryColor"),
    logo,
    credit: mailShowsCredit(hideCredit, value("appBrandpack")),
    footerLine: input.footerLine ?? value("appMailFooter"),
  });
  const inline = logo
    ? html.replace(
        `cid:${logo.cid}`,
        `data:${logo.attachment.contentType};base64,${logo.attachment.content.toString("base64")}`
      )
    : html;
  return { subject: notice.subject, html: inline };
}
