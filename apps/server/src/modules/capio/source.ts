import { z } from "zod";

/** Where a file came from, for its owner: the fields every file in the owner's own lists carries. */
export const sourceSchema = {
  source: z.string().nullable().optional().describe("capio for a file Capio uploaded, otherwise null. A label only."),
  sourceLabel: z.string().nullable().optional().describe("The name of the API key the file was uploaded with"),
  keepAfterLink: z
    .boolean()
    .optional()
    .describe("The owner keeps the file after its link ends; a delete through an API key leaves it alone"),
};

export function sourceFieldsOf(file: { source?: string | null; sourceLabel?: string | null; keepAfterLink?: boolean }) {
  return {
    source: file.source ?? null,
    sourceLabel: file.sourceLabel ?? null,
    keepAfterLink: file.keepAfterLink ?? false,
  };
}
