// S3 / Cloudflare R2 compatible Object Storage helper for Agros media & provenance artifacts
// (Crop Doctor leaf photos, Field Boundary GeoJSONs, and /docs team avatars).
// Uses SHA-256 content-addressed keys and gracefully falls back to deterministic local manifest
// when R2/S3 credentials are not configured.

import crypto from 'node:crypto';

export function resolveObjectStorageConfig(env = process.env) {
  const bucket = env.AGROS_R2_BUCKET || env.AWS_S3_BUCKET || '';
  const endpoint = env.AGROS_R2_ENDPOINT || env.AWS_S3_ENDPOINT || '';
  const publicBaseUrl = env.AGROS_MEDIA_BASE_URL || '';
  const configured = Boolean(bucket && endpoint);
  return {
    provider: env.AGROS_R2_BUCKET ? 'cloudflare-r2' : env.AWS_S3_BUCKET ? 'aws-s3' : 'offline-manifest',
    bucket: bucket || 'agros-local-offline',
    endpoint,
    publicBaseUrl,
    configured,
  };
}

export function buildContentAddressedKey({ namespace = 'crop-doctor', ext = 'webp', bytes }) {
  const safeNs = String(namespace).replace(/[^a-z0-9_-]/gi, '-').toLowerCase();
  const safeExt = String(ext).replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  const digest = crypto
    .createHash('sha256')
    .update(bytes ?? '')
    .digest('hex')
    .slice(0, 24);
  return `agros/${safeNs}/${digest}.${safeExt}`;
}

export function buildObjectPutPlan({ namespace, ext, bytes, contentType = 'application/octet-stream', env = process.env }) {
  const cfg = resolveObjectStorageConfig(env);
  const key = buildContentAddressedKey({ namespace, ext, bytes });
  const sizeBytes = Buffer.isBuffer(bytes) ? bytes.byteLength : Buffer.byteLength(String(bytes ?? ''));
  return {
    provider: cfg.provider,
    bucket: cfg.bucket,
    key,
    contentType,
    sizeBytes,
    url: cfg.publicBaseUrl ? `${cfg.publicBaseUrl.replace(/\/+$/, '')}/${key}` : `offline://${cfg.bucket}/${key}`,
    mode: cfg.configured ? 'remote-s3-compatible' : 'offline-content-addressed',
  };
}
