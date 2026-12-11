interface ShareWithItems {
  id: string;
  files: readonly { id: string }[];
  folders: readonly { id: string }[];
}

/** For each file and folder id, the shares it is in directly (a file inside a shared folder is not counted). */
export function sharesByItem<S extends ShareWithItems>(shares: readonly S[]): Map<string, S[]> {
  const map = new Map<string, S[]>();
  for (const share of shares) {
    for (const item of [...share.files, ...share.folders]) map.set(item.id, [...(map.get(item.id) ?? []), share]);
  }
  return map;
}
