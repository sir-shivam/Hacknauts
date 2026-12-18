import crypto from 'node:crypto';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getS3Client, isS3Configured } from '../config/aws.js';
import { badRequest } from '../utils/errors.js';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function generateProofUploadUrl({ deliveryId, fileName, contentType }) {
  if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
    throw badRequest('INVALID_CONTENT_TYPE', 'Only image/jpeg, image/png, and image/webp are allowed.');
  }

  const sanitized = String(fileName || 'proof.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectKey = `delivery-proofs/${deliveryId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${sanitized}`;

  const client = getS3Client();
  if (!client || !isS3Configured()) {
    // Development-only fallback when AWS S3 bucket/region are not configured
    return {
      mode: 'DEV_LOCAL_FALLBACK',
      s3Configured: false,
      objectKey,
      uploadUrl: null,
      expiresInSeconds: 300,
      note: 'AWS S3 is not configured locally; store objectKey as a development-only reference.'
    };
  }

  const command = new PutObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET,
    Key: objectKey,
    ContentType: contentType
  });

  const uploadUrl = await getSignedUrl(client, command, { expiresIn: 300 });

  return {
    mode: 'AWS_S3_PRESIGNED',
    s3Configured: true,
    objectKey,
    uploadUrl,
    expiresInSeconds: 300
  };
}

export async function generateProofViewUrl(objectKey) {
  if (!objectKey) return null;
  const client = getS3Client();
  if (!client || !isS3Configured()) {
    return null;
  }

  const command = new GetObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET,
    Key: objectKey
  });

  return getSignedUrl(client, command, { expiresIn: 300 });
}
