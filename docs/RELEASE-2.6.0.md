# Amfora 2.6.0

Update notices in the bottom right corner, a signed security level for every release, and a
security update for the web app and the server libraries. Please update soon.

## Security

- **Next.js 15.5.31.** Closes an unauthenticated remote code execution in the image optimization
  API when SVG files are served, a denial of service through server actions, cache poisoning of
  static pages, a response that could reach the wrong client, a cookie exposure on the edge
  runtime and a way around the SVG check in image optimization.
- **Server libraries.** Fastify 5.12.10, Nodemailer 10.6.7, undici 7.30.5 and fast-jwt 6.3.8 get
  their published fixes (header validation, address parsing, certificate checks and redirects,
  expired tokens from the cache), along with newer fast-uri, ip-address, semver and effect.
- **zod 4.** Request validation moves to zod 4, which stops a large list from exhausting memory.
  Serving static files moves to @fastify/static 11.
- **Ceilings on requests.** A share accepts at most 1000 files or folders and 100 recipients per
  request; bulk settings and the order of sign in providers have a ceiling as well.

## Update notices in the corner

- **A required security update shows in red** in the bottom right corner of every page and stays
  until the install is updated. It cannot be hidden.
- **A recommended update shows in amber and a new version in blue.** Both can be hidden until the
  next release; Amfora remembers that per admin.
- **After an update a green notice confirms it** for a week, or until it is closed.
- **Update to** starts the same update as Settings, General, Version, with the same progress. On a
  host without the updater the notice shows the Docker command and a link to the guide.
- The update notice in the menu takes the colour of the notice. Only admins see notices, and
  never on Settings, General itself.

## Signed security levels

- A release can carry a security block inside its signed manifest: the level (required or
  recommended), the version that fixes it, a summary and the advisories. Installs read it only
  after the signature checks out; a release without it is an ordinary update.
- Older installs accept a manifest with the block and show it as an ordinary update.

## Saving settings

- Settings, Customization and Profile save per block. A change opens a line right under its block
  with the number of changes, Discard and Save; Save turns into Saved and the line closes. No
  message pops up in the corner for these saves.
- Saving one block sends only that block, so edits in another block stay as they are. A value that
  is not allowed is marked in red under its field, and a failed save keeps what you typed, with the
  reason and Try again. Enter saves the block, Escape puts it back.
- Leaving a page with unsaved changes asks first: keep editing, discard the changes, or save and leave.

## Upgrading

The first start adds two tables, for hidden notices and for the versions the server has run;
your data stays in place. The first start of 2.6.0 counts as an update, so admins see the green
notice once. To go back to 2.5.1 you need the database backup from before the update.
