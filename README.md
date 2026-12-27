<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/title-dark.webp">
  <img src="docs/readme/title-light.webp" alt="Amfora. Self hosted file sharing: send files, receive files and keep them on storage you control. Apache 2.0, Docker on amd64 and arm64, built in storage or your own S3 bucket." width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/story-dark.webp">
  <img src="docs/readme/story-light.webp" alt="One morning at a small studio, in four steps. 09:02: two video files are picked in My Files. 09:04: one share is made with a password, an end date and a limit of 20 views. 09:29: the client opens the download page in a browser, enters the password and needs no account. 10:34: Activity lists three downloads, from Amsterdam, London and Madrid." width="100%">
</picture>

<br>

<p align="center">
  <a href="https://amfora.solutionmax.net"><b>Website</b></a>
  &nbsp;·&nbsp; <a href="https://amfora.solutionmax.net/docs/">Documentation</a>
  &nbsp;·&nbsp; <a href="#install-amfora">Install</a>
  &nbsp;·&nbsp; <a href="#what-is-in-the-box">Features</a>
  &nbsp;·&nbsp; <a href="https://github.com/Solutionmax/amfora/releases">Releases</a>
  &nbsp;·&nbsp; <a href="#licence-and-attribution">Licence</a>
</p>

<p align="center">
  <a href="https://github.com/Solutionmax/amfora/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Solutionmax/amfora/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="Licence: Apache 2.0" src="https://img.shields.io/badge/licence-Apache--2.0-0079d2"></a>
  <img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24-339933">
  <img alt="Runs on Docker" src="https://img.shields.io/badge/runs%20on-Docker-475467">
  <a href="https://buymeacoffee.com/solutionmax"><img alt="Buy me a coffee" src="https://img.shields.io/badge/Buy%20me%20a%20coffee-ffdd00?logo=buymeacoffee&logoColor=000"></a>
</p>

<br>

Amfora is a self hosted workspace for sending and receiving files. Upload files
to storage you control, turn them into a guarded share, or give someone a
browser link where they can send files back without creating an account.

It runs as one Docker container with SQLite and a bundled storage server, or
with your own S3 compatible bucket. Recipients and senders only need a browser.

### One link, with the rules you set

Select files in **My Files** and choose **Share**. Give the share a name and a
message for the download page, then add what fits the handoff: a password, an
end date, a view limit, recipients who get it by email, or a group so that only
its members can open it. Everything stays editable afterwards, including the
files, and the link comes with a QR code.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/share-dark.webp">
  <img src="docs/readme/share-light.webp" alt="The Shares page with the share Launch video final open beside the list: its link files.example.com/s/launch-video, the two video files, the name and message, a password that is set, who can open it, and the end date and view limit of 20." width="100%">
</picture>

### Files come back without an account

A receive link is a page where clients and partners upload to you. Set how many
files, how large, which types, a password and an end date, and ask for a name or
an email address. What comes in waits under **Receive Files**, with who sent it,
until you download it or copy it to **My Files**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/receive-dark.webp">
  <img src="docs/readme/receive-light.webp" alt="The Receive Files page: three receive links on the left, and Harbor Coffee: shop photos open on the right with 3 of 20 files received, 500 MB per file, an end date, the rules for senders and the three photos Jonas Weber sent." width="100%">
</picture>

### The page your recipient sees

A download page says who shared it, what is in it and how long it stays, with
one button to download everything. It carries your name, logo and colour. This
is the Stage layout; Workbench and Seal are the other two.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/download-dark.webp">
  <img src="docs/readme/download-light.webp" alt="The public download page of Launch video final in the Stage layout: a large message on a blue background, the time left, the total size, and a card with the two video files and a Download All button, after the password was accepted." width="100%">
</picture>

### Secrets that destroy themselves

Send a password or a key as a link that works a set number of times. The text is
encrypted in your browser and the key stays in the part of the link after `#`,
so the server never sees it. The list shows every secret you made and how often
it was opened, never the text.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/secrets-dark.webp">
  <img src="docs/readme/secrets-light.webp" alt="The Secrets page: five secrets with their status, how often each was opened and when it expires, beside the form for a new secret with its lifetime, how many times it can be opened and an optional passphrase." width="100%">
</picture>

### See what happened to every link

**Activity** lists per day what happened to your links: opened, downloaded, a
wrong password, files received, a secret opened, and where the visitor was. A
user sees their own links, an administrator sees everyone. Amfora keeps the city
and country an address points to, never the address itself.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/activity-dark.webp">
  <img src="docs/readme/activity-light.webp" alt="The Activity page for one morning: downloads and openings of Launch video final from Madrid, London and Amsterdam, a wrong password, files received from two senders and a secret that was opened, with a side panel counting 7 downloads this week." width="100%">
</picture>

The same events can reach you by email, as a signed webhook, as a CSV export, or
through the bell in the menu. Recipients you add to a share get a mail like the
one below, with your name, logo and colour.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/mail-dark.webp">
  <img src="docs/readme/mail-light.webp" alt="The mail a recipient gets for a share: the Amfora logo, Maya Lindqvist shared files with you, the share name, the number of files, the size and the end date, and an Open the files button." width="100%">
</picture>

<sub>The pictures show the English interface with demonstration data.</sub>

## Why it exists

Sending large files to clients usually means putting them on someone else's
service. Amfora keeps them on a server and bucket you run, and still gives the
people on the other side a link that works in any browser. The same server
handles the other direction: receive links for files coming in, and secrets for
the passwords that go with them.

---

## What is in the box

| | |
|---|---|
| **Workspace** | Files, folders, downloads and shares, with a dashboard for recent activity and storage usage. |
| **Trash** | Deleted files and folders wait in a trash for 30 days by default, then go for good. Restore puts them back where they were. |
| **Send files** | Download links with optional passwords, end dates, view limits, recipient email notifications and QR codes. |
| **Collect files** | Receive links with optional password, end date, file count, size and type limits. Senders do not need an account. |
| **Limits and lifetime** | A storage limit for the installation and one per user. A default and a maximum lifetime for links. Ended links can be removed by themselves after a number of days. |
| **Groups** | Administrators make groups of users. A share can be limited to one group, and members find such shares under "Shared with me". |
| **Secrets** | Passwords and keys behind a link that destroys itself. Encrypted in the browser, opened a set number of times, optional passphrase. Optionally open to visitors without an account. See [docs/SECRETS.md](docs/SECRETS.md). |
| **Activity** | A log per user of what happened to links and accounts, with the place of a visitor, a CSV export, emails to the maker and signed webhooks. Administrators can clear it. See [docs/ACTIVITY.md](docs/ACTIVITY.md). |
| **Notifications** | A bell in the app shows downloads, received files, opened secrets, links that end soon, storage almost full and infected files. It reads from the activity log. |
| **Virus scan** | Optional. Every uploaded file is checked with ClamAV, and a file that is infected or still being checked cannot be downloaded. Off unless you set `CLAMAV_HOST`. See [docs/VIRUS-SCAN.md](docs/VIRUS-SCAN.md). |
| **API** | API keys with read or full access for other tools. See [docs/API.md](docs/API.md). |
| **Monitoring** | Figures in the Prometheus format for Prometheus and Zabbix, readable with the API key of an administrator. See [docs/MONITORING.md](docs/MONITORING.md). |
| **Storage** | A bundled storage server ([Silo](https://github.com/pgsty/silo), the maintained continuation of MinIO) or an external S3 compatible provider, on infrastructure you control. |
| **Branding** | Application name, description, logo, accent colour, font, corner radius, default language and the layout of the public pages (Stage, Workbench or Seal), all stored on the server. The preview shows the real download, sign in and receive pages and the share mail, and emails carry your logo. A [brandpack](https://amfora.solutionmax.net/brandpack/) removes the "Powered by Amfora" credit and unlocks a background image and custom CSS. |
| **Access** | User invitations, roles, deactivation, trusted devices and TOTP two factor authentication with backup codes. Optional OAuth2 and OIDC sign in. |
| **Sign in security** | Passkeys, an optional requirement that administrators or everyone set up two step sign in or a passkey, and a reset of the two step sign in of another user. |
| **Languages** | English, Dutch, German, French, Spanish, Italian, Portuguese of Brazil and Polish. Italian, Portuguese and Polish were translated without review by a native speaker. |

## More screens

<details>
<summary><b>The workspace, the public pages and the settings, full size</b></summary>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/screen-dashboard-dark.webp">
  <img src="docs/readme/screen-dashboard-light.webp" alt="The dashboard greeting Maya on a Thursday morning: today's downloads, openings and received files, a share that ends soon, and the storage used." width="100%">
</picture>

<em>Dashboard. What happened today, what ends soon, and how much storage is used.</em>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/screen-files-open-dark.webp">
  <img src="docs/readme/screen-files-open-light.webp" alt="My Files inside the folder Photography: six campaign photos in a list, and the panel of campaign-02.jpg with a preview, Download and Share buttons, its size, date, folder and number of downloads." width="100%">
</picture>

<em>My Files. Pick a file for its panel: a preview, its size, folder and downloads.</em>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/screen-pub-receive-dark.webp">
  <img src="docs/readme/screen-pub-receive-light.webp" alt="The public receive page Harbor Coffee: shop photos in the Stage layout: a drop zone, fields for name, email and a description, and the limits of 500 MB per file and 20 files." width="100%">
</picture>

<em>A receive link as the sender sees it, with the limits its owner set.</em>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/screen-pub-secret-dark.webp">
  <img src="docs/readme/screen-pub-secret-light.webp" alt="The public page of a secret: A secret is waiting for you, with one button to show it, and notes that it opens a limited number of times, is encrypted in the browser and expires by itself." width="100%">
</picture>

<em>A secret waits for one press of a button. Loading the page costs nothing, so a chat
app that fetches the link for a preview cannot use it up.</em>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/screen-pub-signin-dark.webp">
  <img src="docs/readme/screen-pub-signin-light.webp" alt="The sign in page: Welcome back, with fields for email or username and password and a link for a forgotten password." width="100%">
</picture>

<em>Sign in, with password recovery, two step sign in and passkeys.</em>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/screen-users-dark.webp">
  <img src="docs/readme/screen-users-light.webp" alt="The Users page: one administrator and five users with their email, groups, storage used against a limit of 10 GB, and their last sign in." width="100%">
</picture>

<em>Users, with their groups, storage and last sign in. Groups have their own page in the menu.</em>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/screen-settings-dark.webp">
  <img src="docs/readme/screen-settings-light.webp" alt="The Settings overview: a rail with Server, Access and Look parts, a list of things to look at such as two step sign in and outgoing email, and a summary of every part." width="100%">
</picture>

<em>Settings, one part at a time. The overview says what still needs a look.</em>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/screen-customization-dark.webp">
  <img src="docs/readme/screen-customization-light.webp" alt="Settings, Customization: name, tagline, logo, accent colour, corner radius, font and the layout of the public pages, beside a live preview of the download page." width="100%">
</picture>

<em>Customization. Changes show in the preview first; visitors see them after Save.</em>

</details>

---

## Make it yours

Everything a visitor sees reads the installation's name, logo and accent colour
from the server, so every recipient sees the same brand on every device. The
free version shows "Powered by Amfora" on the public pages. A
[brandpack](https://amfora.solutionmax.net/brandpack/) is a signed key that
removes that credit and unlocks a background image for the public pages and
custom CSS. It is issued to one organisation, works on every installation that
organisation runs, never expires, and is verified locally with an Ed25519
signature: nothing phones home. Paste it under **Settings → Customization → Brandpack**.
Details for operators are in [docs/BRANDPACK.md](docs/BRANDPACK.md).

## Install Amfora

You need Docker with Compose v2. The installer creates an `amfora` directory,
writes a compose file pinned to the current release, pulls
`ghcr.io/solutionmax/amfora` (amd64 and arm64) and starts it. It refuses
existing installations and does not install Docker.

```bash
curl -fsSL https://amfora.solutionmax.net/get | sh
```

Open <http://localhost:5487>. On a new database, the first account created
through the first run screen becomes the administrator. Later accounts are
ordinary users unless an administrator invites or promotes them.

The compose file publishes the web interface on `5487` and bundled storage on
`9379`. The browser must be able to reach `STORAGE_URL`; the local example uses
`http://127.0.0.1:9379`. The API listens on `3333` inside the container and is
not published.

Prefer plain compose? Use [docker-compose.yaml](docker-compose.yaml) from this
repository, which documents every option, and run `docker compose up -d`.

### Build from source

`curl -fsSL https://amfora.solutionmax.net/get | sh -s -- --source` clones the
release tag and builds it (Git, Bash and Buildx 0.30 or later). From a checkout:

```bash
make build TAG=local
AMFORA_IMAGE=amfora:local docker compose up -d
```

The dedicated builder reuses layers and bounds unused cache to a 4 GB target.
`make clean` reclaims only build cache, preserving images and application data.
See [build and cache management](docs/deployment/build-cache.md).

## Updating

Your files and settings live in the `amfora_data` volume; an update only
replaces the image.

```bash
cd amfora
# set the new version in docker-compose.yaml, for example ghcr.io/solutionmax/amfora:2.0.1
docker compose pull
docker compose up -d
```

The admin area shows when a newer release is out. To have the host install
signed releases for you, set up [over the air updates](docs/OTA.md) once. Every
release is listed on the [releases page](https://amfora.solutionmax.net/releases/).
Keep the previous image until the new one runs, so you can switch back.

## Storage and deployment

The image includes a private storage server, Silo. You can use an
external S3 compatible provider instead:

```yaml
environment:
  ENABLE_S3: "true"
  STORAGE_URL: "https://files.example.com"
  S3_ENDPOINT: "s3.example.com"
  S3_ACCESS_KEY: "your-access-key"
  S3_SECRET_KEY: "your-secret-key"
  S3_BUCKET_NAME: "amfora-files"
  S3_USE_SSL: "true"
```

`STORAGE_URL` is the browser facing URL used for generated upload and download
requests. Put both the app and that storage endpoint behind HTTPS, keep the API
on the private container network, and set `SECURE_SITE=true` for secure cookies.
On an HTTPS address Amfora sends HSTS for its own host, for one year.

The seeded workspace defaults to a 1 GiB maximum file size and 10 GiB maximum
storage per user; an administrator can change those limits in Settings, and set
a different limit for one user. The trash counts toward that limit. See
[`docker-compose.yaml`](docker-compose.yaml) and
[`apps/server/.env.example`](apps/server/.env.example) for the complete
configuration, including S3, proxy, CORS, and rate limit settings.

### Optional virus scan

Set `CLAMAV_HOST` to a [ClamAV](https://www.clamav.net/) scanner (clamd) and
Amfora checks every uploaded file, also the ones received on a receive link,
after the upload. A file that is being checked or is infected cannot be
downloaded, previewed or shared. `CLAMAV_PORT` (3310) and `CLAMAV_MAX_SIZE_MB`
(100) are optional. `docker-compose.yaml` has a commented `clamav` service; it
needs about 1.2 GB of memory. Without `CLAMAV_HOST` nothing changes. See
[docs/VIRUS-SCAN.md](docs/VIRUS-SCAN.md).

Amfora does not promise application level encryption at rest or end to end
encryption. Protect the host or S3 account with the controls appropriate to the
deployment. Passwords are stored as bcrypt hashes, and share passwords are sent
in a request header rather than in a URL.

## Administration

Administrators can invite and manage users, assign roles, configure storage and
limits, customize the application, configure email, and enable authentication
providers. A new installation offers Authentik, GitHub, and Google; any other
compatible OIDC or OAuth 2.0 provider can be added.

**Storage and links.** Under Settings, Storage, an administrator sets the
maximum file size, the default storage per user, the default and maximum
lifetime of links in days (0 means none), how long the trash keeps items
(`trashRetentionDays`, 30 by default) and after how many days an ended link is
removed (`expiredLinkRetentionDays`, 0 by default, which means never). Only the
link goes: the files it pointed to stay. A limit for one user is set in the
user form on the Users page; empty means the default.

**Users and groups.** The Groups page in the menu makes groups and adds or
removes members. On the Users page an administrator can also switch off the two
step sign in of another user, for example after a lost phone. Passkeys stay.

**Two step sign in.** Each user can enable TOTP two factor authentication,
download backup codes, remove trusted devices and add passkeys on the profile
page. Under Settings, Sign in, an administrator can require two step sign in or
a passkey from administrators or from everyone (`twoFactorRequired`, off by
default). Turning it on signs nobody out. API keys and external providers are not
affected. If it locks you out, see [Locked out of two step sign in](#locked-out-of-two-step-sign-in).
Passkeys need an https address or `localhost`.

Password reset requires password authentication and a working SMTP
configuration. Invite links are one time registration links.

**Monitoring.** `GET /api/v1/metrics` gives figures in the Prometheus format,
readable with the API key of an administrator. See
[docs/MONITORING.md](docs/MONITORING.md).

**Release notes and updates.** Settings shows what the version you run brought,
in your language. Administrators also see a notice in the menu when an update
is available.

## Backups and upgrades

For bundled storage, back up the persistent `/app/server` directory, including
`prisma/amfora.db`, `minio-data`, and the hidden files next to them. For
external S3, back up the SQLite database and the S3 bucket according to the
provider’s procedure. Keep the persistent volume when replacing the image;
startup applies schema changes and seeds missing configuration/provider data.

Upgrading to 2.4.0 adds its tables and columns by itself at the first start:
the trash, scan status, passkeys, groups and the limit per user. Nothing is
asked and your data stays in place. A share stays open to anyone with the link
until somebody limits it to a group. Going back to an older version needs the
database backup from before the upgrade: take a copy of `prisma/amfora.db`
(with the rest of `/app/server` for bundled storage) first, and put it back
when you return to an older version. Whatever was done in 2.4.0 is lost with it. The full list is in the
[2.4.0 release notes](docs/RELEASE-2.4.0.md), which also name three security
repairs: install this release soon.

Upgrading to 2.4.1 adds the tables for sessions and upload reservations and seals
existing files under a private name; names, content and shares stay as they are.
Sessions from before the update are not accepted any more, so everybody signs in
once. An API client should give `size` when it asks for an upload address. External
sign in needs `APP_URL` set to the public address. The full list is in the
[2.4.1 release notes](docs/RELEASE-2.4.1.md): a security release, install it soon.

Upgrading to 2.5.0 adds a storage limit column to groups and the mail footer
setting; your data stays in place. The session cookie is now marked secure when
`APP_URL` starts with https, so sign in through that address. The full list is in
the [2.5.0 release notes](docs/RELEASE-2.5.0.md).

Upgrading to 2.5.1 adds columns for Capio to API keys, files and shares; your
data stays in place. It brings a fourth look for the public pages (Paper), Capio
in the app, and settings that save again on every settings page. The full list
is in the [2.5.1 release notes](docs/RELEASE-2.5.1.md).

Upgrading to 2.6.0 adds two tables, for hidden update notices and for the versions
the server has run; your data stays in place. It brings update notices in the
bottom right corner, a signed security level for releases and a security update
for Next.js and the server libraries: install it soon. The full list is in the
[2.6.0 release notes](docs/RELEASE-2.6.0.md).

Upgrading to 2.6.1 replaces the bundled storage server by one that keeps new files
in a newer format. Your files stay in place and nothing is asked, but 2.6.0 and
older cannot open files that were added after the upgrade: **copy `/app/server`
before you upgrade.** It is a security release, install it soon. Shares made before
2.6.1 can hold a whole folder where one file was ticked; the
[2.6.1 release notes](docs/RELEASE-2.6.1.md) say how to check that.

Installations created under Palmr are migrated from `prisma/palmr.db` to
`prisma/amfora.db`, while an existing internal bucket is preserved when no
explicit bucket override is supplied. Verify a test share and download after
an upgrade.

To recover a password from a trusted operator shell:

```bash
docker compose exec amfora sh -lc 'cd /app/amfora-app && ./reset-password.sh'
```

Use `--list` to list users. This tool bypasses normal account flows: it also lifts a pause after wrong
passwords, and it can make an inactive user active again.

## Security

### Locked out of two step sign in

If the only administrator loses the authenticator while `twoFactorRequired` is on, start the
server with `TWO_FACTOR_REQUIRED=off` (the other values are `admins` and `all`). It wins over
the setting in the database, and Settings then shows the select as set by the server
configuration. Restart, sign in, repair the account (set up a new second step or reset it from the
Users page), remove the variable and restart again. Capitals, spaces and quotes around the value
do not matter; any other value is ignored, and the server log says so at start.

With Docker Compose, `docker compose restart` does not read the environment again: after you change
`docker-compose.yaml` run `docker compose up -d`, which recreates the container.

### Security configuration

Set `APP_URL` to the canonical browser origin (for example `https://files.example.com`)
before enabling password reset email. Public deployments must use HTTPS for both app
and storage and `SECURE_SITE=true`. The API binds to loopback inside the container by
default; publish only the web and storage services through your TLS ingress.

Client supplied IP headers are ignored by default. Only behind an ingress that replaces
incoming forwarding headers and blocks direct web access, set
`TRUST_CLIENT_IP_HEADERS=true` for the web process and `TRUST_PROXY=127.0.0.1,::1`
for the API's known proxy hops. Never configure blanket trust of arbitrary proxies.
Behind Cloudflare the visitor named in `CF-Connecting-IP` is then used for rate limits
and for the place shown in Activity.
Without this opt in, request rate limits conservatively share the proxy address;
password failures are additionally limited per account.

Public upload clients must request a server generated temporary key with filename,
extension and byte size, then register that same authorized upload. Registration
needs an object name that starts with your own user id and is not in use, and the
object must already be in storage: its size is measured there, not taken from the
client. Old clients that choose arbitrary object keys must be updated. Two factor login now requires the `challengeId` returned by the
password step; it expires after five minutes and is single use. Existing remembered
devices must complete 2FA again to receive a secure random device cookie.

## Development

```bash
cd apps/web && pnpm install && pnpm dev       # http://localhost:3000
cd apps/server && pnpm install && pnpm dev   # http://localhost:3333
```

Run server tests with `cd apps/server && pnpm test`. Before opening a change,
the web checks `pnpm format:check` and `pnpm type-check` are useful alongside
the repository’s normal build and lint commands.

## Origins

Amfora began as a fork of [Palmr](https://github.com/kyantech/Palmr), archived in
February 2026, and has been developed independently since. Attribution and
modification notices are in [NOTICE](NOTICE).

## Licence and attribution

Amfora is licensed under the Apache License 2.0; see [LICENSE](LICENSE). The
bundled `silo` and `mcli` programs are separate, unmodified AGPL 3.0 programs
redistributed with the image. See [NOTICE](NOTICE) and
[`LICENSES/AGPL-3.0.txt`](LICENSES/AGPL-3.0.txt) for attribution and source
information.

---

<sub>Amfora, a <a href="https://solutionmax.net/">SolutionMAX</a> product ·
<a href="https://amfora.solutionmax.net/">Website</a> ·
<a href="https://amfora.solutionmax.net/docs/">Documentation</a> ·
<a href="https://amfora.solutionmax.net/legal.html">Legal &amp; privacy</a></sub>

## Support the work

Built and maintained by [SolutionMAX](https://solutionmax.net/).
If Amfora helps your team, you can [support the work](https://buymeacoffee.com/solutionmax).
