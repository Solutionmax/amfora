import { GetObjectCommand } from "@aws-sdk/client-s3";

import { bucketName, s3Client } from "../../config/storage.config";

/** The first and the last byte of a piece of a file, both included, as in a Range header. */
export interface ByteRange {
  start: number;
  end: number;
}

/**
 * The piece a Range header asks for. A player asks for one to skip through a video. Null means the
 * whole file: no header, or one this server does not serve, such as several pieces at once.
 * "outside" means the file ends before the piece starts.
 */
export function parseRange(header: string | undefined, size: number): ByteRange | "outside" | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  if (!match || (match[1] === "" && match[2] === "")) return null;
  const last = size - 1;

  if (match[1] === "") {
    const length = Number(match[2]);
    return length === 0 || size === 0 ? "outside" : { start: Math.max(0, size - length), end: last };
  }

  const start = Number(match[1]);
  const end = match[2] === "" ? last : Math.min(Number(match[2]), last);
  if (match[2] !== "" && Number(match[2]) < start) return null;
  return start > last ? "outside" : { start, end };
}

/** Reads only that piece from storage. */
export async function openObjectRange(objectName: string, { start, end }: ByteRange): Promise<NodeJS.ReadableStream> {
  if (!s3Client) throw new Error("S3 client is not configured. Storage is initializing, please wait...");
  const response = await s3Client.send(
    new GetObjectCommand({ Bucket: bucketName, Key: objectName, Range: `bytes=${start}-${end}` })
  );
  if (!response.Body) throw new Error("No body in S3 response");
  return response.Body as NodeJS.ReadableStream;
}
