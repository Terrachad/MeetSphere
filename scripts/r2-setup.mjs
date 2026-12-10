// One-time bucket setup: delete recordings after the keeping period, clear abandoned uploads,
// and let the app's own addresses upload and play files from the browser.
// Run with: npm run r2:setup   (reads the R2 values from .env; prints no secrets)
import nextEnv from '@next/env';
import { PutBucketCorsCommand, PutBucketLifecycleConfigurationCommand, S3Client } from '@aws-sdk/client-s3';

const KEEP_DAYS = 30;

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

const origins = [...new Set(['http://localhost:3100', 'http://localhost:3102', BETTER_AUTH_URL].filter(Boolean))];

await client.send(
  new PutBucketLifecycleConfigurationCommand({
    Bucket: R2_BUCKET,
    LifecycleConfiguration: {
      Rules: [
        { ID: 'delete-old-recordings', Status: 'Enabled', Filter: { Prefix: 'recordings/' }, Expiration: { Days: KEEP_DAYS } },
        { ID: 'clear-abandoned-uploads', Status: 'Enabled', Filter: { Prefix: '' }, AbortIncompleteMultipartUpload: { DaysAfterInitiation: 1 } },
      ],
    },
  }),
);

await client.send(
  new PutBucketCorsCommand({
    Bucket: R2_BUCKET,
    CORSConfiguration: {
      CORSRules: [{ AllowedOrigins: origins, AllowedMethods: ['PUT', 'GET', 'HEAD'], AllowedHeaders: ['content-type'], MaxAgeSeconds: 3600 }],
    },
  }),
);

console.log(`Bucket set up: recordings are deleted after ${KEEP_DAYS} days; uploads allowed from ${origins.join(', ')}.`);
