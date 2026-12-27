import { RefusedError } from "./refused";

/** What a disk and a zip program take for one file or folder. */
export const MAX_NAME_LENGTH = 255;

/**
 * Why a name for a file or folder cannot be used, or null when it can. A name becomes a path in a
 * zip and on the disk of whoever downloads it, so it must stay one part of a path. Only for new
 * names: an item that has another kind of name already keeps working and can be renamed.
 */
export function nameProblem(name: string): string | null {
  if (name.trim() === "") return "A name cannot be empty.";
  if (name.length > MAX_NAME_LENGTH) return `A name can have at most ${MAX_NAME_LENGTH} characters.`;
  if (name === "." || name === "..") return "A name cannot be only dots.";
  if (/[/\\\p{Cc}]/u.test(name)) return "A name cannot contain a slash, a backslash or a line break.";
  return null;
}

/** For the places that report a refusal by throwing. */
export function assertName(name: string): void {
  const problem = nameProblem(name);
  if (problem) throw new RefusedError(problem);
}
