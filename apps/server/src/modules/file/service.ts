import { S3StorageProvider } from "../../providers/s3-storage.provider";
import { StorageProvider } from "../../types/storage";
import { ByteRange, openObjectRange } from "./object-range";

export class FileService {
  private storageProvider: StorageProvider;

  constructor() {
    // Always use S3 (Garage internal or external S3)
    this.storageProvider = new S3StorageProvider();
  }

  async getPresignedPutUrl(objectName: string, expires: number = 3600, size?: number): Promise<string> {
    return await this.storageProvider.getPresignedPutUrl(objectName, expires, size);
  }

  async getPresignedGetUrl(objectName: string, expires: number = 3600, fileName?: string): Promise<string> {
    return await this.storageProvider.getPresignedGetUrl(objectName, expires, fileName);
  }

  async deleteObject(objectName: string): Promise<void> {
    try {
      await this.storageProvider.deleteObject(objectName);
    } catch (err) {
      console.error("Erro no removeObject:", err);
      throw err;
    }
  }

  async getObjectSize(objectName: string): Promise<number> {
    return this.storageProvider.getObjectSize(objectName);
  }

  async getObjectEtag(objectName: string): Promise<string | null> {
    return this.storageProvider.getObjectEtag(objectName);
  }

  async copyObject(source: string, destination: string): Promise<void> {
    return this.storageProvider.copyObject(source, destination);
  }

  async getObjectStream(objectName: string): Promise<NodeJS.ReadableStream> {
    try {
      return await this.storageProvider.getObjectStream(objectName);
    } catch (err) {
      console.error("Error getting object stream:", err);
      throw err;
    }
  }

  async getObjectRange(objectName: string, range: ByteRange): Promise<NodeJS.ReadableStream> {
    return openObjectRange(objectName, range);
  }

  // Multipart upload methods
  async abortMultipartUploads(objectName: string): Promise<void> {
    await this.storageProvider.abortMultipartUploads(objectName);
  }

  async createMultipartUpload(objectName: string): Promise<string> {
    return await this.storageProvider.createMultipartUpload(objectName);
  }

  async getPresignedPartUrl(
    objectName: string,
    uploadId: string,
    partNumber: number,
    expires: number = 3600,
    length?: number
  ): Promise<string> {
    return await this.storageProvider.getPresignedPartUrl(objectName, uploadId, partNumber, expires, length);
  }

  async completeMultipartUpload(
    objectName: string,
    uploadId: string,
    parts: Array<{ PartNumber: number; ETag: string }>
  ): Promise<void> {
    await this.storageProvider.completeMultipartUpload(objectName, uploadId, parts);
  }

  async abortMultipartUpload(objectName: string, uploadId: string): Promise<void> {
    await this.storageProvider.abortMultipartUpload(objectName, uploadId);
  }
}
