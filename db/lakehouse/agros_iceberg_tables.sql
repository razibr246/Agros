-- Apache Iceberg / Lakehouse Partitioned Table Definitions for Agros Historical Climate & Harvest Archives
-- Partitioned by division, year, and season for time-travel climate & yield backtesting.

CREATE TABLE IF NOT EXISTS agros_lakehouse.climate_daily_iceberg (
  upazila_id STRING,
  division STRING,
  obs_date DATE,
  season STRING,
  tmax_c DOUBLE,
  tmin_c DOUBLE,
  rain_mm DOUBLE,
  et0_mm DOUBLE,
  source STRING
)
USING iceberg
PARTITIONED BY (division, years(obs_date), season);

CREATE TABLE IF NOT EXISTS agros_lakehouse.harvest_lots_iceberg (
  lot_id STRING,
  upazila STRING,
  district STRING,
  crop STRING,
  grade STRING,
  quantity_kg DOUBLE,
  farm_gate_price_tk DOUBLE,
  harvest_date DATE,
  provenance_hash STRING
)
USING iceberg
PARTITIONED BY (district, months(harvest_date));
