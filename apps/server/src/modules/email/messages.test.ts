import assert from "node:assert/strict";
import { test } from "node:test";

import { filesReceivedNotice, formatSize, passwordResetNotice, shareReceivedNotice } from "./messages";
import { contrast, noticeHtml, noticeMessage, textOn } from "./notice";

const brand = { appName: "Acme", logo: null };
const EVIL = '<img src=x onerror="bad()">';

test("the password reset keeps its link and its one hour, in the notice layout", () => {
  const url = "https://files.example.test/reset-password?token=abc%20def";
  const message = noticeMessage(passwordResetNotice(url), brand);
  assert.equal(message.subject, "Reset your password");
  assert.ok(message.html.includes(`href="${url}"`));
  assert.match(message.html, /expire in 1 hour/);
  assert.ok(message.html.includes("max-width: 480px"), "same card as the other notices");
  assert.ok(message.text.includes(url));
  assert.match(message.text, /expire in 1 hour/);
});

test("the share mail names the sender and the share and links to it", () => {
  const link = "https://files.example.test/s/abc";
  const message = noticeMessage(shareReceivedNotice(link, "Holiday photos", "Anita"), brand);
  assert.equal(message.subject, "Shared with you: Holiday photos");
  assert.ok(message.html.includes(`href="${link}"`));
  assert.ok(message.html.includes("Anita shared files with you"));
  assert.ok(message.html.includes("\u201cHoliday photos\u201d is ready to download."));
  assert.ok(message.text.includes("\u201cHoliday photos\u201d is ready to download."));
  assert.ok(message.text.includes(link));
});

test("the received files mail lists every file and who sent them", () => {
  const message = noticeMessage(filesReceivedNotice("Inbox", 2, ["a.pdf", "b.png"], "Bob"), brand);
  assert.equal(message.subject, "New files received: Inbox");
  assert.ok(message.html.includes("Bob uploaded 2 files to your receive link \u201cInbox\u201d."));
  for (const file of ["a.pdf", "b.png"]) {
    assert.ok(message.html.includes(`>${file}</td>`));
    assert.ok(message.text.includes(`File: ${file}`));
  }
  const one = noticeMessage(filesReceivedNotice("Inbox", 1, ["a.pdf"], "Bob"), brand);
  assert.equal(one.html.includes("1 files"), false);
  assert.ok(one.html.includes("Bob uploaded a file"));
});

test("text typed by people is escaped wherever it lands in the html", () => {
  const share = noticeMessage(shareReceivedNotice('https://x.test/"><b>', EVIL, EVIL), { appName: EVIL, logo: null });
  const received = noticeMessage(filesReceivedNotice(EVIL, 1, [EVIL], EVIL), { appName: EVIL, logo: null });
  for (const html of [share.html, received.html]) {
    assert.doesNotMatch(html, /<img src=x|<b>/);
    assert.ok(html.includes("&lt;img src=x onerror=&quot;bad()&quot;&gt;"));
  }
});

test("every mail has a plain text part with the title, the text, the facts and the footer", () => {
  const message = noticeMessage(filesReceivedNotice("Inbox", 1, ["a.pdf"], "Bob"), brand);
  assert.ok(message.text.startsWith("Acme\n"));
  assert.ok(message.text.includes("A file was uploaded"));
  assert.ok(message.text.includes("File: a.pdf"));
  assert.ok(message.text.endsWith("You can open and manage these files in your dashboard."));
  assert.ok(!message.text.includes("<"));
});

test("a button only gets a web address; javascript:, data: and the like give no button", () => {
  for (const url of [
    "javascript:alert(1)",
    "data:text/html;base64,PGI+",
    "ftp://x.test/a",
    "//evil.test",
    " https://x.test",
  ]) {
    const message = noticeMessage(shareReceivedNotice(url, "Photos", "Anita"), brand);
    assert.equal(message.html.includes("<a href="), false, url);
    assert.equal(message.html.includes(url), false, url);
    assert.equal(message.text.includes(url), false, url);
    assert.equal(message.text.includes("Open the files"), false, url);
  }
  const ok = noticeMessage(shareReceivedNotice("http://x.test/s/a", "Photos", "Anita"), brand);
  assert.ok(ok.html.includes('href="http://x.test/s/a"'));
});

test("line breaks in names cannot fake lines in the plain text part", () => {
  const message = noticeMessage(
    shareReceivedNotice("https://x.test/s/a", "Photos\nFake: line", "Anita\r\n\r\nBcc: x"),
    brand
  );
  assert.equal(message.text.includes("\nFake: line"), false);
  assert.equal(message.text.includes("\r"), false);
  assert.match(message.text, /Anita Bcc: x shared files with you/);
  assert.match(message.text, /\u201cPhotos Fake: line\u201d is ready/);
  const received = noticeMessage(filesReceivedNotice("Inbox", 1, ["a\nb.txt"], "Bob"), brand);
  assert.ok(received.text.includes("File: a b.txt"));
});

test("names are clipped to 200 characters in the text and in the subject", () => {
  const long = "x".repeat(300);
  const share = noticeMessage(shareReceivedNotice("https://x.test/s/a", long, long), brand);
  assert.ok(share.subject.length <= "Shared with you: ".length + 200);
  assert.equal(share.text.includes("x".repeat(201)), false);
  const received = noticeMessage(filesReceivedNotice(long, 1, [long], long), brand);
  assert.equal(received.text.includes("x".repeat(201)), false);
  assert.ok(received.subject.length <= "New files received: ".length + 200);
});

test("a file name with a comma stays one row", () => {
  const message = noticeMessage(filesReceivedNotice("Inbox", 2, ["a, b.txt", "c.txt"], "Bob"), brand);
  assert.ok(message.text.includes("File: a, b.txt"));
  assert.equal((message.html.match(/>File<\/td>/g) ?? []).length, 2);
});

test("the share mail shows how many files, how big and until when, as tiles", () => {
  const facts = { files: 3, bytes: 25_794_150, expiration: new Date("2026-12-18T10:00:00Z") };
  const message = noticeMessage(shareReceivedNotice("https://x.test/s/a", "Photos", "Anita", facts), brand);
  for (const fact of [">3</div>", ">24.6 MB</div>", ">18 Dec 2026</div>"]) assert.ok(message.html.includes(fact), fact);
  assert.ok(message.html.includes('class="amf-tile"'));
  assert.ok(
    message.text.includes("Files: 3") &&
      message.text.includes("Size: 24.6 MB") &&
      message.text.includes("Until: 18 Dec 2026")
  );
  const september = shareReceivedNotice("https://x.test/s/a", "P", "A", {
    ...facts,
    expiration: new Date("2026-09-28T12:00:00Z"),
  });
  assert.ok(noticeHtml(september, brand).includes(">28 Sep 2026</div>"), "September fits a tile too");
  const open = noticeMessage(
    shareReceivedNotice("https://x.test/s/a", "Photos", "Anita", { ...facts, expiration: null }),
    brand
  );
  assert.equal(open.text.includes("Until"), false);
  const bare = noticeMessage(shareReceivedNotice("https://x.test/s/a", "Photos", "Anita"), brand);
  assert.equal(bare.html.includes('class="amf-tile"'), false, "no facts, no tiles");
});

test("many, repeated or long facts become a list instead of tiles", () => {
  const received = noticeMessage(filesReceivedNotice("Inbox", 2, ["a.pdf", "b.png"], "Bob"), brand);
  assert.equal(received.html.includes('class="amf-tile"'), false);
  const long = noticeHtml(
    { subject: "s", title: "t", text: "x", rows: [["When", "11 Dec, 12:49 UTC"]], footer: "f" },
    { appName: "Acme" }
  );
  assert.equal(long.includes('class="amf-tile"'), false);
});

test("the received files mail gets a button to the received files", () => {
  const message = noticeMessage(
    filesReceivedNotice("Inbox", 1, ["a.pdf"], "Bob", "https://x.test/reverse-shares"),
    brand
  );
  assert.ok(message.html.includes('href="https://x.test/reverse-shares"'));
  assert.ok(message.text.includes("Open received files: https://x.test/reverse-shares"));
});

test("the link stands under the button as text, and the kicker above the title", () => {
  const html = noticeMessage(passwordResetNotice("https://x.test/reset-password?token=a"), brand).html;
  assert.ok(html.includes("Paste this link in your browser"));
  assert.ok(html.includes(">x.test/reset-password?token=a</a>"));
  assert.ok(html.includes(">Your account</p>"));
});

test("button text stays readable on any brand colour", () => {
  assert.equal(textOn("#1757e8"), "#ffffff");
  assert.equal(textOn("#f5c518"), "#0e2036", "yellow gets dark text");
  for (const color of ["#1757e8", "#f5c518", "#1f7a4d", "#ffffff", "#000000", "#777777"]) {
    assert.ok(contrast(color, textOn(color)) >= 4, color);
  }
  const html = noticeHtml(
    { subject: "s", title: "t", text: "x", button: { label: "Go", url: "https://x.test" }, footer: "f" },
    { appName: "Lemon", color: "#f5c518" }
  );
  assert.ok(html.includes('color: #0e2036; text-decoration: none;">Go</a>'));
});

test("without a logo the seal shows the first letter of the name; a bad colour falls back", () => {
  const html = noticeHtml(
    { subject: "s", title: "t", text: "x", footer: "f" },
    { appName: "studio Verde", color: "red;x" }
  );
  assert.ok(html.includes(">S</td>"));
  assert.equal(html.includes("red;x"), false);
});

test("sizes read like the app shows them", () => {
  assert.equal(formatSize(0), "0 B");
  assert.equal(formatSize(512), "512 B");
  assert.equal(formatSize(1536), "1.5 KB");
  assert.equal(formatSize(25_794_150), "24.6 MB");
  assert.equal(formatSize(1048575), "1 MB");
  assert.equal(formatSize(0.5), "0 B");
  assert.equal(formatSize(1024 ** 5 * 3), "3072 TB");
});
