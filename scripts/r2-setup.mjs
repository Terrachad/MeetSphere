// One-time bucket setup: delete recordings after the keeping period, clear abandoned uploads,
// and let the app's own addresses upload and play files from the browser.
// Run with: npm run r2:setup   (reads the R2 values from .env; prints no secrets)
import nextEnv from '@next/env';
import { PutBucketCorsCommand, PutBucketLifecycleConfigurationCommand, S3Client } from '@aws-sdk/client-s3';

const KEEP_DAYS = 30;
const LIVE_ADDRESS = 'https://meetsphere.vo.digital';

nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, BETTER_AUTH_URL } = process.env;
if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
  console.error('Fill in the four R2 values in .env first.');
  process.exit(1);
}

const client = new S3Client({
  region: 'auto',
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
});

const origins = [...new Set([LIVE_ADDRESS, 'http://localhost:3100', 'http://localhost:3102', BETTER_AUTH_URL].filter(Boolean))];

const lifecycle = new PutBucketLifecycleConfigurationCommand({
  Bucket: R2_BUCKET,
  LifecycleConfiguration: {
    Rules: [
      { ID: 'delete-old-recordings', Status: 'Enabled', Filter: { Prefix: 'recordings/' }, Expiration: { Days: KEEP_DAYS } },
      { ID: 'clear-abandoned-uploads', Status: 'Enabled', Filter: { Prefix: '' }, AbortIncompleteMultipartUpload: { DaysAfterInitiation: 1 } },
    ],
  },
});

const corsRules = [{ AllowedOrigins: origins, AllowedMethods: ['PUT', 'GET', 'HEAD'], AllowedHeaders: ['content-type'], MaxAgeSeconds: 3600 }];
const cors = new PutBucketCorsCommand({ Bucket: R2_BUCKET, CORSConfiguration: { CORSRules: corsRules } });

try {
  await client.send(lifecycle);
  await client.send(cors);
  console.log(`Bucket set up: recordings are deleted after ${KEEP_DAYS} days; uploads allowed from ${origins.join(', ')}.`);
} catch (error) {
  if (error?.name !== 'AccessDenied') throw error;
  // An "Object Read & Write" token, the safer kind for the app, can't change bucket settings.
  console.log(`This key can store files but not change the bucket's settings. Set them once in the Cloudflare dashboard:

  R2 -> ${R2_BUCKET} -> Settings -> CORS Policy -> Add CORS policy, paste:
${JSON.stringify(corsRules, null, 2).replace(/^/gm, '    ')}

  R2 -> ${R2_BUCKET} -> Settings -> Object lifecycle rules -> Add rule:
    name "delete-old-recordings", prefix "recordings/", delete objects ${KEEP_DAYS} days after upload.`);
}
