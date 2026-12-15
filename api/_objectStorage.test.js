import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveObjectStorageConfig,
  buildContentAddressedKey,
  buildObjectPutPlan,
} from './_objectStorage.js';

test('objectStorage resolves R2/S3 or offline fallback and creates SHA-256 keys', () => {
  const offline = resolveObjectStorageConfig({});
  assert.equal(offline.provider, 'offline-manifest');
  assert.equal(offline.configured, false);

  const r2 = resolveObjectStorageConfig({
    AGROS_R2_BUCKET: 'agros-media',
    AGROS_R2_ENDPOINT: 'https://r2.example.com',
    AGROS_MEDIA_BASE_URL: 'https://cdn.agros.bd',
  });
  assert.equal(r2.provider, 'cloudflare-r2');
  assert.equal(r2.configured, true);

  const key = buildContentAddressedKey({ namespace: 'crop-doctor', ext: 'webp', bytes: 'sample-leaf' });
  assert.match(key, /^agros\/crop-doctor\/[a-f0-9]{24}\.webp$/);

  const plan = buildObjectPutPlan({
    namespace: 'crop-doctor',
    ext: 'webp',
    bytes: 'sample-leaf',
    env: { AGROS_R2_BUCKET: 'agros-media', AGROS_R2_ENDPOINT: 'https://r2.example.com', AGROS_MEDIA_BASE_URL: 'https://cdn.agros.bd' },
  });
  assert.equal(plan.mode, 'remote-s3-compatible');
  assert.ok(plan.url.startsWith('https://cdn.agros.bd/agros/crop-doctor/'));
});
