export type StoredObject = {
  key: string;
  bucket: string;
  url: string;
  sizeBytes: number;
  mimeType: string;
};

export type PutObjectInput = {
  organizationId: string;
  originalName: string;
  mimeType: string;
  body: Buffer;
};

export interface ObjectStorage {
  putObject(input: PutObjectInput): Promise<StoredObject>;
  getSignedUrl(key: string, expiresInSeconds?: number): Promise<string>;
  deleteObject(key: string): Promise<void>;
}

export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');
