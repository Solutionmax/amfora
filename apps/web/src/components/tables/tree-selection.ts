interface Item {
  id: string;
  parentId: string | null;
}

type Parents = ReadonlyMap<string, string | null>;

const parentsOf = (items: Item[]): Parents => new Map(items.map((item) => [item.id, item.parentId]));

/** The folders around an item, from the nearest up. */
function foldersAround(parents: Parents, id: string): string[] {
  const around: string[] = [];
  let parentId = parents.get(id);
  while (parentId && parents.has(parentId) && !around.includes(parentId)) {
    around.push(parentId);
    parentId = parents.get(parentId);
  }
  return around;
}

/** The picked items together with everything in the picked folders: a shared folder shares all it holds. */
export function withContents(items: Item[], picked: Iterable<string>): Set<string> {
  const byParent = new Map<string, string[]>();
  for (const { id, parentId } of items) {
    if (!parentId) continue;
    const siblings = byParent.get(parentId);
    if (siblings) siblings.push(id);
    else byParent.set(parentId, [id]);
  }

  const all = new Set<string>();
  const waiting = [...picked];
  while (waiting.length > 0) {
    const id = waiting.pop()!;
    if (all.has(id)) continue;
    all.add(id);
    waiting.push(...(byParent.get(id) ?? []));
  }
  return all;
}

/**
 * Picks or drops one item. A folder is picked with everything in it. A file never picks the folder
 * around it, and dropping something from a picked folder drops that folder too and keeps the rest:
 * a folder in the list would share everything in it.
 */
export function toggleItem(items: Item[], picked: string[], id: string): string[] {
  const all = withContents(items, picked);
  const contents = withContents(items, [id]);
  if (!all.has(id)) return [...new Set([...picked, ...contents])];

  const dropped = new Set([...contents, ...foldersAround(parentsOf(items), id)]);
  return [...all].filter((other) => !dropped.has(other));
}

/** The folders that are not picked themselves but hold something that is. */
export function partlySelected(items: Item[], picked: ReadonlySet<string>): Set<string> {
  const parents = parentsOf(items);
  return new Set([...picked].flatMap((id) => foldersAround(parents, id)).filter((id) => !picked.has(id)));
}
