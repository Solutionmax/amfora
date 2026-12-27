type FileInFolder = { folderId?: string | null };
type FolderInFolder = { id: string; name: string; parentId?: string | null };

/**
 * Everything below a folder with its path in the zip. A folder with nothing in it comes back as a
 * path without a file, so the zip can keep it.
 */
export function folderEntries<F extends FileInFolder>(
  files: F[],
  folders: FolderInFolder[],
  folderId: string,
  path = ""
): Array<{ file: F | null; path: string }> {
  const direct = files.filter((file) => file.folderId === folderId).map((file) => ({ file, path }));
  const below = folders
    .filter((folder) => folder.parentId === folderId)
    .flatMap((folder) => folderEntries(files, folders, folder.id, path ? `${path}/${folder.name}` : folder.name));
  const entries = [...direct, ...below];
  return entries.length === 0 && path ? [{ file: null, path }] : entries;
}

/**
 * What was picked with its path in the zip: the files, and the folders with all that is in them.
 * Something picked that is inside a picked folder as well comes along with that folder, once. A file
 * out of a folder that was not picked stands at the top.
 */
export function pickedEntries<F extends FileInFolder>(
  picked: { files: F[]; folders: FolderInFolder[] },
  files: F[],
  folders: FolderInFolder[]
): Array<{ file: F | null; path: string }> {
  const parents = new Map([...folders, ...picked.folders].map((folder) => [folder.id, folder.parentId]));
  const roots = new Set(picked.folders.map((folder) => folder.id));
  const isInside = (folderId: string | null | undefined): boolean =>
    !!folderId && (roots.has(folderId) || isInside(parents.get(folderId)));

  return [
    ...picked.files.filter((file) => !isInside(file.folderId)).map((file) => ({ file, path: "" })),
    ...picked.folders
      .filter((folder) => !isInside(folder.parentId))
      .flatMap((folder) => folderEntries(files, folders, folder.id, folder.name)),
  ];
}

/** The entries without the files that cannot be downloaded, which would stop the whole zip, and how many those are. */
export function leaveOut<F>(everything: Array<{ file: F | null; path: string }>, isOut: (file: NoInfer<F>) => boolean) {
  const entries = everything.filter(({ file }) => !file || !isOut(file));
  return { entries, leftOut: everything.length - entries.length };
}

/** Asks an address for every entry, and gives what the zip is made of. */
export const downloadItemsOf = <F extends { name: string }>(
  entries: Array<{ file: F | null; path: string }>,
  addressOf: (file: F) => Promise<string>
) =>
  Promise.all(
    entries.map(async ({ file, path }) => ({
      url: file ? await addressOf(file) : null,
      name: [path, file?.name].filter(Boolean).join("/"),
    }))
  );

// A name from before the server had a rule for names can still hold these.
const cleanPart = (part: string) => {
  const clean = part.replace(/\p{Cc}/gu, "");
  return /^\s*\.{0,2}\s*$/.test(clean) ? "_" : clean;
};

const cleanPath = (name: string) => name.split(/[/\\]/).map(cleanPart).join("/");

const numbered = (path: string, number: number) => {
  const start = path.lastIndexOf("/") + 1;
  const dot = path.lastIndexOf(".");
  const end = dot > start ? dot : path.length;
  return `${path.slice(0, end)} (${number})${path.slice(end)}`;
};

/** Every folder a path goes through, in lower case: "A/b/c.txt" gives "a" and "a/b". */
const foldersOf = (path: string) => {
  const parts = path.toLowerCase().split("/").slice(0, -1);
  return parts.map((_, index) => parts.slice(0, index + 1).join("/"));
};

/**
 * The names the files get inside the zip, in the same order. A zip takes a name as a path and keeps
 * one file per name, so every part is made safe and a second file with the same name gets a number.
 * Capitals do not make a difference, because they do not on Windows and a Mac.
 */
export function zipEntryNames(names: string[]): string[] {
  const paths = names.map(cleanPath);
  const taken = new Set(paths.flatMap(foldersOf));
  return paths.map((path) => {
    let name = path;
    for (let number = 1; taken.has(name.toLowerCase()); number++) name = numbered(path, number);
    taken.add(name.toLowerCase());
    return name;
  });
}
