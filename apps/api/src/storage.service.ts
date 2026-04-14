import { Injectable } from '@nestjs/common';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Readable } from 'stream';
import { mkdir, writeFile } from 'fs/promises';
import { createWriteStream } from 'fs';
import { dirname } from 'path';
import { pipeline } from 'stream/promises';

@Injectable()
export class StorageService {
  private readonly client = new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY ?? '',
      secretAccessKey: process.env.S3_SECRET_KEY ?? '',
    },
  });

  private readonly publicClient = new S3Client({
    endpoint: process.env.S3_PUBLIC_ENDPOINT ?? process.env.S3_ENDPOINT,
    region: process.env.S3_REGION,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY ?? '',
      secretAccessKey: process.env.S3_SECRET_KEY ?? '',
    },
  });

  getPublicUrl(bucket: string, objectKey: string) {
    const base = process.env.S3_PUBLIC_ENDPOINT ?? process.env.S3_ENDPOINT;
    return `${base}/${bucket}/${objectKey}`;
  }

  async getUploadUrl(bucket: string, objectKey: string, contentType: string) {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        ContentType: contentType,
      }),
      { expiresIn: 900 },
    );
  }

  async getSignedDownloadUrl(bucket: string, objectKey: string, expiresIn = 900) {
    return getSignedUrl(
      this.publicClient,
      new GetObjectCommand({ Bucket: bucket, Key: objectKey }),
      { expiresIn },
    );
  }

  async getObjectStream(bucket: string, objectKey: string, range?: string) {
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        ...(range ? { Range: range } : {}),
      }),
    );

    const body = response.Body;
    if (!body || !(body instanceof Readable)) {
      throw new Error('Storage object body is not readable');
    }

    return {
      body,
      contentType: response.ContentType ?? 'application/octet-stream',
      contentLength: response.ContentLength,
      contentRange: response.ContentRange,
      acceptRanges: response.AcceptRanges ?? 'bytes',
    };
  }

  async uploadObject(
    bucket: string,
    objectKey: string,
    body: Readable | Buffer,
    contentType: string,
    contentLength?: number,
  ) {
    await this.ensureBucket(bucket);
    await this.client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: body,
        ContentType: contentType,
        ...(contentLength ? { ContentLength: contentLength } : {}),
      }),
    );
  }

  private async ensureBucket(bucket: string) {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch {
      await this.client.send(new CreateBucketCommand({ Bucket: bucket }));
    }
  }

  async objectExists(bucket: string, objectKey: string) {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
      return true;
    } catch {
      return false;
    }
  }

  async deleteObject(bucket: string, objectKey: string) {
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
    } catch {
      return;
    }
  }

  async deletePrefix(bucket: string, prefix: string) {
    try {
      const listed = await this.client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix }));
      const objects = listed.Contents ?? [];
      await Promise.all(
        objects
          .map((item) => item.Key)
          .filter((key): key is string => Boolean(key))
          .map((key) => this.deleteObject(bucket, key)),
      );
    } catch {
      return;
    }
  }

  async downloadObjectToFile(bucket: string, objectKey: string, targetPath: string) {
    const response = await this.client.send(new GetObjectCommand({ Bucket: bucket, Key: objectKey }));
    const body = response.Body;

    if (!body || !(body instanceof Readable)) {
      throw new Error('Storage object body is not readable');
    }

    await mkdir(dirname(targetPath), { recursive: true });
    await pipeline(body, createWriteStream(targetPath));
  }

  async getObjectText(bucket: string, objectKey: string) {
    const response = await this.client.send(new GetObjectCommand({ Bucket: bucket, Key: objectKey }));
    const body = response.Body;

    if (!body || !(body instanceof Readable)) {
      throw new Error('Storage object body is not readable');
    }

    const chunks: Buffer[] = [];
    for await (const chunk of body) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    return Buffer.concat(chunks).toString('utf-8');
  }

  async listObjectKeys(bucket: string, prefix: string) {
    const listed = await this.client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix }));
    return (listed.Contents ?? [])
      .map((item) => item.Key)
      .filter((key): key is string => Boolean(key));
  }

  async saveReadableToFile(stream: Readable, targetPath: string) {
    await mkdir(dirname(targetPath), { recursive: true });
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    await writeFile(targetPath, Buffer.concat(chunks));
  }
}
