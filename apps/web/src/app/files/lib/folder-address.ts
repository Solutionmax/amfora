interface AddressFolder {
  id: string;
  name: string;
  parentId?: string | null;
}

/** The address of a folder in My Files. It holds the id: two names can look the same without their accents. */
export function filesAddress(search: string, folderId: string | null): string {
  const params = new URLSearchParams(search);
  if (folderId) params.set("folder", folderId);
  else params.delete("folder");
  const query = params.toString();
  return query ? `/files?${query}` : "/files";
}

/** How addresses named a folder up to 2.6.0. */
const oldSlug = (name: string): string =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** The folders from the top level down to this one. */
export function folderPath<T extends AddressFolder>(folderId: string | null, folders: T[]): T[] {
  const path: T[] = [];
  let current = folders.find((folder) => folder.id === folderId);
  while (current) {
    path.unshift(current);
    const { parentId } = current;
    current = parentId ? folders.find((folder) => folder.id === parentId) : undefined;
  }
  return path;
}

/** The folder an address points at: by id, or by the folder names in an address from an older version. */
export function findFolder<T extends AddressFolder>(value: string | null, folders: T[]): T | null {
  if (!value) return null;
  const byId = folders.find((folder) => folder.id === value);
  if (byId) return byId;

  const parts = value.split("/");
  const isOldAddressOf = (folder: T): boolean => {
    const path = folderPath(folder.id, folders);
    return (
      path.length === parts.length &&
      path.every((step, index) => step.id === parts[index] || oldSlug(step.name) === parts[index])
    );
  };
  return folders.find(isOldAddressOf) ?? null;
}
