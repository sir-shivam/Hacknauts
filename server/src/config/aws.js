import { S3Client } from '@aws-sdk/client-s3';

let cachedClient = null;

export function isS3Configured() {
  return Boolean(process.env.AWS_S3_BUCKET && process.env.AWS_REGION);
}

export function getS3Client() {
  if (!isS3Configured()) {
    return null;
  }
  if (cachedClient) {
    return cachedClient;
  }

  const config = {
    region: process.env.AWS_REGION
  };

  if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
    config.credentials = {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
    };
  }

  cachedClient = new S3Client(config);
  return cachedClient;
}
