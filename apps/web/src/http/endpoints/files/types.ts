import type { AxiosResponse } from "axios";

import type { ScanStatus } from "@/components/files/scan-status";

export interface FileItem {
  id: string;
  name: string;
  description: string | null;
  extension: string;
  size: string;
  objectName: string;
  userId: string;
  folderId: string | null;
  downloads?: number;
  scanStatus?: ScanStatus | null;
  scanDetail?: string | null;
  /** "capio" for a file Capio uploaded. */
  source?: string | null;
  /** The name of the key the file came with. */
  sourceLabel?: string | null;
  /** Kept after its link ends: Capio's delete leaves it alone. */
  keepAfterLink?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FileOperationRequest {
  name: string;
  description?: string;
  extension: string;
  size: number;
  objectName: string;
  folderId?: string;
}

export interface FileOperationResponse {
  file: FileItem;
  message: string;
}

export interface MessageOnlyResponse {
  message: string;
}

export interface UrlResponse {
  url: string;
}

export interface PresignedUrlResponse extends UrlResponse {
  objectName: string;
}

export interface DownloadUrlResponse extends UrlResponse {
  expiresIn: number;
}

export type EmbedKind = "image" | "video" | "audio";

/** What anybody may know about a file that can be embedded. */
export interface EmbedInfo {
  name: string;
  /** Size in bytes. */
  size: number;
  kind: EmbedKind;
  /** When the share that keeps the file public was made. */
  sharedAt?: string | null;
  /** When the file stops being public; null or absent when it never does. */
  expiresAt?: string | null;
}

export interface ListFiles200 {
  files: FileItem[];
}

export type CheckFileBody = FileOperationRequest;
export type RegisterFileBody = FileOperationRequest;

export interface UpdateFileBody {
  name?: string;
  description?: string | null;
}

export interface MoveFileBody {
  folderId: string | null;
}

// Multipart upload types
export interface CreateMultipartUploadBody {
  size?: number;
  filename: string;
  extension: string;
}

export interface CreateMultipartUploadResponse {
  uploadId: string;
  objectName: string;
}

export interface GetMultipartPartUrlParams {
  uploadId: string;
  objectName: string;
  partNumber: string;
}

export interface GetMultipartPartUrlResponse {
  url: string;
}

export interface MultipartPart {
  PartNumber: number;
  ETag: string;
}

export interface CompleteMultipartUploadBody {
  uploadId: string;
  objectName: string;
  parts: MultipartPart[];
}

export interface CompleteMultipartUploadResponse {
  message: string;
}

export interface AbortMultipartUploadBody {
  uploadId: string;
  objectName: string;
}

export interface AbortMultipartUploadResponse {
  message: string;
}

export interface GetPresignedUrlParams {
  size?: number;
  filename: string;
  extension: string;
}

export type RegisterFile201 = FileOperationResponse;
export type UpdateFile200 = FileOperationResponse;
export type MoveFile200 = FileOperationResponse;
export type DeleteFile200 = MessageOnlyResponse;
export type CheckFile201 = MessageOnlyResponse;
export type GetPresignedUrl200 = PresignedUrlResponse;
export type GetDownloadUrl200 = DownloadUrlResponse;
export type CreateMultipartUpload201 = CreateMultipartUploadResponse;
export type GetMultipartPartUrl200 = GetMultipartPartUrlResponse;
export type CompleteMultipartUpload200 = CompleteMultipartUploadResponse;
export type AbortMultipartUpload200 = AbortMultipartUploadResponse;

export type GetPresignedUrlResult = AxiosResponse<GetPresignedUrl200>;
export type RegisterFileResult = AxiosResponse<RegisterFile201>;
export type CheckFileResult = AxiosResponse<CheckFile201>;
export type ListFilesResult = AxiosResponse<ListFiles200>;
export type GetDownloadUrlResult = AxiosResponse<GetDownloadUrl200>;
export type GetEmbedInfoResult = AxiosResponse<EmbedInfo>;
export type DeleteFileResult = AxiosResponse<DeleteFile200>;
export type UpdateFileResult = AxiosResponse<UpdateFile200>;
export type MoveFileResult = AxiosResponse<MoveFile200>;
export type CreateMultipartUploadResult = AxiosResponse<CreateMultipartUpload201>;
export type GetMultipartPartUrlResult = AxiosResponse<GetMultipartPartUrl200>;
export type CompleteMultipartUploadResult = AxiosResponse<CompleteMultipartUpload200>;
export type AbortMultipartUploadResult = AxiosResponse<AbortMultipartUpload200>;
