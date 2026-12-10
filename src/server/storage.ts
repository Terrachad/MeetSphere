import 'server-only';
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const UPLOAD_LINK_SECONDS = 10 * 60;
const PLAYBACK_LINK_SECONDS = 60 * 60;

function settings() {
  const { R2_ACCOUNT_ID: account, R2_ACCESS_KEY_ID: key, R2_SECRET_ACCESS_KEY: secret, R2_BUCKET: bucket } = process.env;
  return account && key && secret && bucket ? { account, key, secret, bucket } : null;
}

export function storageConfigured(): boolean {
  return settings() !== null;
}

function connect() {
  const config = settings();
  if (!config) throw new Error('Cloudflare R2 is not configured');
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${config.account}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: config.key, secretAccessKey: config.secret },
  });
  return { client, bucket: config.bucket };
}

/** A link the browser can upload exactly `bytes` bytes to, once, for ten minutes. */
export async function uploadLink(objectKey: string, bytes: number, mimeType: string): Promise<string> {
  const { client, bucket } = connect();
  const command = new PutObjectCommand({ Bucket: bucket, Key: objectKey, ContentLength: bytes, ContentType: mimeType });
  return getSignedUrl(client, command, { expiresIn: UPLOAD_LINK_SECONDS, signableHeaders: new Set(['content-length', 'content-type']) });
}

export async function playbackLink(objectKey: string): Promise<string> {
  const { client, bucket } = connect();
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: objectKey }), { expiresIn: PLAYBACK_LINK_SECONDS });
}

/** The stored size of an object, or null when it isn't there. */
export async function storedSize(objectKey: string): Promise<number | null> {
  const { client, bucket } = connect();
  try {
    const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
    return head.ContentLength ?? null;
  } catch {
    return null;
  }
}

export async function deleteObject(objectKey: string): Promise<void> {
  const { client, bucket } = connect();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
}
