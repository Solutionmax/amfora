/** Everything is kept equally long, so what was deleted first goes first. Days left are too coarse to tell. */
export function firstToGo<T extends { deletedAt: string }>(items: readonly T[]): T | null {
  return items.reduce<T | null>((first, item) => (!first || item.deletedAt < first.deletedAt ? item : first), null);
}
