# Amfora 2.5.1

A fourth look for the public pages, Capio in the app, and settings that save again. Shares,
receive links, secrets and the API work as before.

## Paper, a new look for the public pages

- **A share opens as sheets on a sand table.** Photos show a real preview, other files are drawn
  with their name. Download all hands the files out one by one.
- **Sign in with a ring** that closes once you are signed in.
- **Secrets on paper.** On `/secret` you write on a sheet and turn it over to get the link, which
  opens once. The person who opens it turns the sheet and shreds it when done.
- **An embedded file** shows as a print, with a ring for the time the link has left.
- Paper sits next to Stage, Workbench and Seal under Settings, Customization. Existing
  installations keep the look they have; new installations start on Stage.

## Capio in the app

- **Capio is recognised by its API key.** When the Capio screen capture app calls the API, the key
  is marked as Capio, with its version and system.
- **What Capio uploads carries a Capio label** and lands in a Capio folder in My Files. Only what
  Capio uploads itself gets the label.
- **A Capio page in the menu** lists the captures and their links. The menu item shows once Capio
  is connected. Capio links no longer fill up Shares.
- **Keep after the link ends.** In the file panel the owner can keep a capture when its link
  ends. Only the owner can set this, in the browser. A delete through an API key leaves a kept
  file in place; deleting a whole folder through a key still removes everything in it.

## Fixed

- Settings save again on every settings page (General, Storage, Email, Sign in, Secrets, and
  Activity and webhooks). In 2.5.0 a save from these pages went to the wrong address and failed.
- This server under Settings, General shows the address Amfora is installed on (`APP_URL`)
  instead of a placeholder.
- A share password change always reaches the server, from whichever page it is made.
- The embed info of a file gives when it was shared and when its link ends, for the print on
  the embed page.

## Upgrading

The first start adds columns for Capio to API keys, files and shares; your data stays in place.
To go back to 2.5.0 you need the database backup from before the update.
