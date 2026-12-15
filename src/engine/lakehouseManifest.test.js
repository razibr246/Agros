import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIcebergPartitionPath,
  buildIcebergSnapshotManifest,
} from './lakehouseManifest.js';

test('buildIcebergSnapshotManifest partitions records into Apache Iceberg v2 layout', () => {
  const path = buildIcebergPartitionPath({
    table: 'climate_daily_iceberg',
    division: 'Rajshahi',
    year: 2026,
    season: 'boro',
  });
  assert.equal(path, 'lakehouse/climate_daily_iceberg/division=rajshahi/year=2026/season=boro');

  const manifest = buildIcebergSnapshotManifest({
    table: 'harvest_lots_iceberg',
    snapshotId: 1001,
    records: [
      { division: 'Rajshahi', year: 2026, season: 'boro' },
      { division: 'Rajshahi', year: 2026, season: 'boro' },
      { division: 'Sylhet', year: 2026, season: 'aman' },
    ],
  });
  assert.equal(manifest.format, 'apache-iceberg-v2');
  assert.equal(manifest.totalRecords, 3);
  assert.equal(manifest.partitions.length, 2);
});
