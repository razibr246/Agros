// Pure Apache Iceberg / Delta-compatible Lakehouse partition & snapshot manifest builder
// for Agros historical climate, GloFAS flood, and harvest-lot archives.

export function buildIcebergPartitionPath({ table = 'harvest_lots_iceberg', division = 'Rajshahi', year = 2026, season = 'boro' } = {}) {
  const clean = (v) => String(v).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  return `lakehouse/${clean(table)}/division=${clean(division)}/year=${Number(year) || 2026}/season=${clean(season)}`;
}

export function buildIcebergSnapshotManifest({ table = 'harvest_lots_iceberg', records = [], snapshotId = Date.now() } = {}) {
  const partitions = new Map();
  for (const r of records) {
    const p = buildIcebergPartitionPath({
      table,
      division: r.division ?? r.district ?? 'national',
      year: r.year ?? 2026,
      season: r.season ?? 'all',
    });
    partitions.set(p, (partitions.get(p) ?? 0) + 1);
  }
  return {
    format: 'apache-iceberg-v2',
    table,
    snapshotId,
    totalRecords: records.length,
    partitions: Array.from(partitions.entries()).map(([path, rowCount]) => ({ path, rowCount })),
  };
}
