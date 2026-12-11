import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { FastifyInstance } from "fastify";

import { routeApp } from "../../../test-support/route-app";
import { testSession } from "../../../test-support/session";
import { useTestDatabase } from "../../../test-support/test-db";
import { noticeHtml, noticeText, type Notice } from "./notice";

// The footer line under every mail, and the mail preview of the Customization page.
const database = useTestDatabase();

let app: FastifyInstance;
let prisma: typeof import("../../shared/prisma").prisma;

const SMTP_PASS = "stored-smtp-password-value";
const notice: Notice = { subject: "S", title: "T", text: "Text", footer: "Why you got this" };

before(async () => {
  ({ prisma } = await import("../../shared/prisma"));
  app = await routeApp();
  for (const id of ["boss", "emma"]) {
    await prisma.user.create({
      data: {
        id,
        firstName: id,
        lastName: "Clarke",
        username: id,
        email: `${id}@example.test`,
        isAdmin: id === "boss",
      },
    });
  }
  await prisma.appConfig.update({ where: { key: "smtpPass" }, data: { value: SMTP_PASS } });
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  database.cleanup();
});

const as = async (userId: string) => ({ token: await testSession(app, { userId, isAdmin: userId === "boss" }) });
const preview = async (payload: object, userId?: string) =>
  app.inject({ method: "POST", url: "/app/mail-preview", cookies: userId ? await as(userId) : undefined, payload });

test("the footer line goes under the card, escaped, above the credit", () => {
  const html = noticeHtml(notice, {
    appName: "Amfora",
    credit: true,
    footerLine: "Northfield <b>Studio</b>, Amsterdam",
  });
  assert.match(html, /Northfield &lt;b&gt;Studio&lt;\/b&gt;, Amsterdam/);
  assert.doesNotMatch(html, /<b>Studio<\/b>/);
  assert.ok(html.indexOf("Northfield") < html.indexOf("Powered by"), "the own line comes first");
  assert.ok(html.indexOf("Why you got this") < html.indexOf("Northfield"), "and it sits under the card");

  const text = noticeText(notice, { appName: "Amfora", credit: true, footerLine: "Northfield Studio,\nAmsterdam" });
  assert.match(text, /\nNorthfield Studio, Amsterdam\n/);
  assert.ok(text.indexOf("Northfield") < text.indexOf("Powered by"));
});

test("without a footer line the mail has no extra line", () => {
  const html = noticeHtml(notice, { appName: "Amfora", credit: false, footerLine: "  " });
  assert.equal(html, noticeHtml(notice, { appName: "Amfora", credit: false }));
});

test("the footer line setting is checked when saved", async () => {
  const cookies = await as("boss");
  const long = await app.inject({
    method: "PATCH",
    url: "/app/configs/appMailFooter",
    cookies,
    payload: { value: "x".repeat(201) },
  });
  assert.equal(long.statusCode, 400);
  const broken = await app.inject({
    method: "PATCH",
    url: "/app/configs",
    cookies,
    payload: [{ key: "appMailFooter", value: "one\ntwo" }],
  });
  assert.equal(broken.statusCode, 400);
  const fine = await app.inject({
    method: "PATCH",
    url: "/app/configs/appMailFooter",
    cookies,
    payload: { value: "Northfield Studio, Keizersgracht 12" },
  });
  assert.equal(fine.statusCode, 200, fine.body);
});

test("the preview draws the real mail with the draft name, colour and footer line", async () => {
  const res = await preview(
    { appName: "Northfield", color: "#be123c", footerLine: "Keizersgracht 12, Amsterdam", showCredit: false },
    "boss"
  );
  assert.equal(res.statusCode, 200, res.body);
  const { subject, html } = res.json();
  assert.equal(subject, "Shared with you: Q4 report");
  assert.match(html, /boss Clarke/, "the admin is the sample sender");
  assert.match(html, /Northfield/);
  assert.match(html, /#be123c/);
  assert.match(html, /Keizersgracht 12, Amsterdam/);
  assert.match(html, /Q4 report/);
  assert.match(html, /Powered by/, "without a brand pack the credit stays");
  assert.doesNotMatch(html, new RegExp(SMTP_PASS));
});

test("without a draft the preview uses the stored settings", async () => {
  const res = await preview({}, "boss");
  assert.equal(res.statusCode, 200, res.body);
  assert.match(res.json().html, /Northfield Studio, Keizersgracht 12/, "the footer line saved above");
});

test("the preview works on a production server without APP_URL", async () => {
  const saved = { appUrl: process.env.APP_URL, nodeEnv: process.env.NODE_ENV };
  delete process.env.APP_URL;
  process.env.NODE_ENV = "production";
  try {
    const res = await preview({}, "boss");
    assert.equal(res.statusCode, 200, res.body);
    assert.match(res.json().html, /share\.example\.com\/s\/example/);
  } finally {
    for (const [key, value] of [
      ["APP_URL", saved.appUrl],
      ["NODE_ENV", saved.nodeEnv],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("the preview refuses a draft it cannot draw", async () => {
  for (const payload of [{ color: "red" }, { footerLine: "x".repeat(201) }, { appName: "" }, { other: 1 }]) {
    const res = await preview(payload, "boss");
    assert.equal(res.statusCode, 400, JSON.stringify(payload));
  }
});

test("the preview is for administrators", async () => {
  assert.equal((await preview({}, "emma")).statusCode, 403);
  assert.equal((await preview({})).statusCode, 401);
});
