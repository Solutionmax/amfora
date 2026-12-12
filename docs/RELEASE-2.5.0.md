# Amfora 2.5.0

A new look for the whole app, mails in a new layout and pages that open straight away. Shares,
receive links, secrets and the API work as before.

## New look

- **A calm layout on every page.** The dashboard shows what happened today and what ends soon.
  My Files has a panel for the selected file. Shares are one list with one panel and the
  downloads per share. Receive Files, Secrets, Activity (per day), the profile and the
  notifications follow the same layout.
- **Admin pages in the menu.** Users, Groups and Settings have their own place. Settings has its
  own menu with one page per part; Customization sits inside Settings, with a preview of the mail.
- **A page per user and per group.** From a user's page you send a password reset link. A group
  can have its own storage limit: a user in several groups gets the highest, and an own limit of
  the user still wins.
- **Mails in a new layout**, with the files, the size and the end date of the share. An optional
  line under every mail holds your address or company name (Settings, General).

## Faster

- The bare address goes straight to the dashboard or to the sign in page, decided by the server.
- The sign in state and the app information load together, and only the default fonts load up
  front. The wait screen with the logo is gone.

## Fixed

- A file shared on its own from inside a folder that is not part of the share now shows on the
  share page, and Download All works for it.
- Upload by drag and drop works again.
- A receive link no longer counts a file twice against its file limit.
- A folder inside a share shows its current contents and size on the share page.
- Storage figures are no longer rounded to 0.01 GB, so small files show their size.
- An end date in the past is refused.
- Share and receive pages ask search engines not to index them.
- An embed link opened in a browser shows the file on a page; players and other apps still get the
  file itself.

## For administrators

- **The session cookie is marked secure when `APP_URL` starts with https.** Sign in through that
  https address. Signing in over plain http on the local network then no longer keeps you signed in.
  Set `SECURE_SITE=false` only when you really serve Amfora over plain http.
- Set a time zone with `TZ` in the compose file (for example `TZ: Europe/Madrid`), so times in the
  app match yours.

## Upgrading

The first start adds a storage limit column to groups and the mail footer setting; your data stays
in place. To go back to 2.4.1 you need the database backup from before the update.
