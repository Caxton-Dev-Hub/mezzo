export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');

export interface StorageProvider {
  getPresignedUploadUrl(key: string, contentType: string): Promise<string>;
  getPresignedDownloadUrl(key: string): Promise<string>;
  readUpload(key: string, maxBytes: number): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
}
