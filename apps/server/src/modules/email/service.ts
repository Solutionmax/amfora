import nodemailer from "nodemailer";

import { getCanonicalOrigin } from "../../shared/canonical-origin";
import { ConfigService } from "../config/service";
import { mailShowsCredit } from "./credit";
import { mailLogo } from "./logo";
import { filesReceivedNotice, passwordResetNotice, shareReceivedNotice, testNotice, type ShareFacts } from "./messages";
import { noticeMessage, type Notice } from "./notice";

interface SmtpConfig {
  smtpEnabled: string;
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPass: string;
  smtpSecure?: string;
  smtpNoAuth?: string;
  smtpTrustSelfSigned?: string;
  smtpFromName?: string;
  smtpFromEmail?: string;
}

export class EmailService {
  private configService = new ConfigService();

  private async storedConfig(): Promise<SmtpConfig> {
    const value = (key: string) => this.configService.getValue(key);
    return {
      smtpEnabled: await value("smtpEnabled"),
      smtpHost: await value("smtpHost"),
      smtpPort: await value("smtpPort"),
      smtpUser: await value("smtpUser"),
      smtpPass: await value("smtpPass"),
      smtpSecure: await value("smtpSecure"),
      smtpNoAuth: await value("smtpNoAuth"),
      smtpTrustSelfSigned: await value("smtpTrustSelfSigned"),
      smtpFromName: await value("smtpFromName"),
      smtpFromEmail: await value("smtpFromEmail"),
    };
  }

  private transporterFor(config: SmtpConfig) {
    const port = Number(config.smtpPort);
    const security = config.smtpSecure || "auto";
    return nodemailer.createTransport({
      host: config.smtpHost,
      port,
      secure: security === "ssl" || (security === "auto" && port === 465),
      requireTLS: security === "tls" || (security === "auto" && (port === 587 || port === 25)),
      ...(security === "none" ? {} : { tls: { rejectUnauthorized: config.smtpTrustSelfSigned !== "true" } }),
      ...(config.smtpNoAuth === "true" ? {} : { auth: { user: config.smtpUser, pass: config.smtpPass } }),
    });
  }

  /** Sends a short mail to this address, with the given settings or else the saved ones. Throws why it failed. */
  async sendTest(to: string, config?: SmtpConfig): Promise<void> {
    const stored = await this.storedConfig();
    // An older caller does not send the sender: then the saved one counts.
    const used = { ...stored, ...config };
    if (used.smtpEnabled !== "true") throw new Error("SMTP is not enabled");
    await this.send(used, to, testNotice());
  }

  /** Sends one mail in the notice layout. Resolves false when sending email is switched off. */
  private async deliver(to: string, notice: Notice): Promise<boolean> {
    const config = await this.storedConfig();
    if (config.smtpEnabled !== "true") return false;
    await this.send(config, to, notice);
    return true;
  }

  private async send(config: SmtpConfig, to: string, notice: Notice): Promise<void> {
    const appName = await this.configService.getValue("appName");
    const color = await this.configService.getValue("appPrimaryColor").catch(() => undefined);
    // A missing setting is no logo.
    const logo = await mailLogo(await this.configService.getValue("appLogo").catch(() => ""));
    const credit = mailShowsCredit(
      await this.configService.getValue("appHideCredit").catch(() => ""),
      await this.configService.getValue("appBrandpack").catch(() => "")
    );

    const footerLine = await this.configService.getValue("appMailFooter").catch(() => "");

    await this.transporterFor(config).sendMail({
      from: { name: config.smtpFromName ?? "", address: config.smtpFromEmail ?? "" },
      to,
      ...noticeMessage(notice, { appName, color, logo, credit, footerLine }),
    });
  }

  private async deliverOrThrow(to: string, notice: Notice): Promise<void> {
    if (!(await this.deliver(to, notice))) throw new Error("SMTP is not enabled");
  }

  async sendPasswordResetEmail(to: string, resetToken: string, _origin?: string) {
    const resetUrl = `${getCanonicalOrigin()}/reset-password?token=${encodeURIComponent(resetToken)}`;
    await this.deliverOrThrow(to, passwordResetNotice(resetUrl));
  }

  /** Sends a notice to one address. Resolves false when sending email is switched off. */
  async sendNotice(to: string, notice: Notice): Promise<boolean> {
    return this.deliver(to, notice);
  }

  async sendShareNotification(
    to: string,
    shareLink: string,
    shareName?: string,
    senderName?: string,
    facts?: ShareFacts
  ) {
    await this.deliverOrThrow(to, shareReceivedNotice(shareLink, shareName || "Files", senderName || "Someone", facts));
  }

  async sendReverseShareBatchFileNotification(
    recipientEmail: string,
    reverseShareName: string,
    fileCount: number,
    fileNames: string[],
    uploaderName: string
  ) {
    await this.deliverOrThrow(
      recipientEmail,
      filesReceivedNotice(
        reverseShareName,
        fileCount,
        fileNames,
        uploaderName,
        `${getCanonicalOrigin()}/reverse-shares`
      )
    );
  }
}
