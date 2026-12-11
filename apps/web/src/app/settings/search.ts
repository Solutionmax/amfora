import type { PartId } from "./constants";

export interface SearchEntry {
  part: PartId;
  /** What the person reads: a part, a block or a setting. */
  label: string;
  /** The part it sits in, shown next to it. */
  where: string;
}

const MAX_RESULTS = 8;
const normalize = (value: string) => value.toLocaleLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();

/**
 * Settings whose name holds every word typed, best first: a name that starts with the query, then
 * one with a word that starts with it, then the rest. Each label once.
 */
export function searchSettings(entries: readonly SearchEntry[], query: string, max = MAX_RESULTS): SearchEntry[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const rank = (label: string) => {
    const text = normalize(label);
    if (!words.every((word) => text.includes(word))) return -1;
    if (text.startsWith(words[0])) return 0;
    return text.split(/\s+/).some((word) => word.startsWith(words[0])) ? 1 : 2;
  };

  const seen = new Set<string>();
  return entries
    .map((entry, index) => ({ entry, index, rank: rank(entry.label) }))
    .filter((item) => item.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((item) => item.entry)
    .filter((entry) => {
      const key = `${entry.part}:${entry.label}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, max);
}
