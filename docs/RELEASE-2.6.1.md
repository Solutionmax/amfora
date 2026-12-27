# Amfora 2.6.1

A security release. The bundled storage server is replaced by a maintained one, a share holds
exactly what you ticked, and many faults in sign in, sharing and uploads are gone. Please install
it soon, and copy your data directory first (see Upgrading).

## Check your older shares

- **Ticking one file inside a folder also shared the whole folder**, in New share and when you
  changed the files of a share, without saying so. From now on you share exactly what is ticked, and a folder that is
  partly in the share shows that.
- Shares made before 2.6.1 keep what they hold. Open the share, choose Add files, and untick a
  folder that you did not mean to share.

## Security

- **A maintained storage server.** The image now holds Silo, which continues MinIO, in place of a
  MinIO release from 2024. It closes CVE-2026-41145, CVE-2026-40344 and CVE-2025-31489: somebody
  who knew the name of the storage account could write to the bundled storage without its password.
  Installations with external S3 storage did not use that server.
- **An account of its own.** Amfora now uses a storage account with a random name and rights on one
  bucket only, made again at every start. The old account and its sign in on port 9378 stop.
- **Rules for the browser.** Pages run only the scripts of Amfora itself, and https installs send
  HSTS for one year.
- **Sign in says less.** Sign in and Forgot password give the same answer whether an account exists
  or not. Reset and invite links are stored as a hash.
- **Second step.** Wrong codes count towards the pause, a code works once, and new backup codes and
  switching the second step on ask for your password.
- **Settings stay private.** Visitors can read only the few settings the pages need.
- **Visitors see less of a share.** The people it was sent to and the account ids of a share are
  left out, and a link with a password shows only its name in previews.

## Shares

- A limit on views now covers downloads, zips and embeds too. Files can be downloaded for 12 hours
  after opening the share in that browser. Embeds of files that are only in such a share stop working.
- Notify mails only the people you picked, and says so when a mail did not go out.
- A share whose views are all taken shows as Used up. Every file a visitor takes is counted.
- A zip never leaves out a file because another one has the same name, and says so when it leaves
  out a file that the virus scan blocks.
- Opening a folder in New share, or pressing Enter in its search box, no longer creates the share.

## Files and receive links

- Back, Forward, reload and saved addresses work in My Files, also for folders whose names differ
  only in an accent. An upload stays in the folder where you started it.
- Moving two folders into each other at the same moment is refused; it could stop the server.
- A receive link says before sending why a file is refused, and afterwards which files arrived.
- Files without an extension arrive, and a new name can no longer hold a slash or a control
  character.

## Sign in and settings

- Remember this device works. Tick it once more on devices that you ticked before.
- A longer "Shortest password" no longer locks people out who have a shorter one.
- The last active administrator cannot be removed, deactivated or made a member.
- Numbers in Settings have a lowest and a highest value. A stored number that is too high counts as
  the highest, any other wrong one as the default. For the largest file and the storage per person,
  0 or empty means no limit.
- Send a test email sends an email.

## Look and keyboard

- Every accent colour can be read in both themes. Custom CSS that sets `--primary` now goes before
  the colour in Settings.
- The download page, the dialogs and the file tree work with the keyboard, and their buttons and
  checkboxes have names for a screen reader.

## For administrators and scripts

- A request can be at most 1 MB on `/api/v1`, as before (`API_V1_BODY_LIMIT_KB`), and 2 MB on the other
  addresses, where it was 256 MB (`API_BODY_LIMIT_MB`). File uploads are not affected.
- Scripts that a proxy adds to the pages are blocked.
- Own clients for receive links: send large files in parts of exactly 5 MB, or the size divided by
  10,000 and rounded up when that is more.
- `/folders?parentId=` gives only the folders in that folder, `/files` can answer in pages, and a
  request without sign in gets 401. `PATCH /users/:id/image` is gone.
- The storage server uses about 120 MB more memory than the old one.

## Upgrading

Your data stays in place and nothing is asked. **Copy `/app/server` before you upgrade.** The new
storage server keeps files in a newer format: files that are added after the upgrade cannot be
opened by 2.6.0 and older. To go back completely, put that copy back together with the older image.

Download addresses that were handed out just before the upgrade stop working; the share links
themselves keep working. The new file `.storage-credentials` in the data directory belongs in your
backups. HSTS applies to installs on https; `SECURE_SITE=false` turns it off, and also stops marking
the session cookie as secure.
