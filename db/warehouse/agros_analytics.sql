-- Agros Analytical Data Warehouse Views (DuckDB / BigQuery / Postgres Analytical Layer)
-- Aggregates national harvest lots, Q10 spoilage exposure, and Upazila surplus/deficit balances.

CREATE OR REPLACE VIEW v_upazila_crop_supply AS
SELECT
  upazila,
  district,
  crop,
  COUNT(*) AS lot_count,
  SUM(quantity_kg) AS total_kg,
  AVG(farm_gate_price_tk) AS avg_farm_gate_tk,
  AVG(traditional_retail_price_tk) AS avg_retail_tk,
  MIN(shelf_life_hours) AS min_shelf_life_hours
FROM agros_harvest_lots
GROUP BY upazila, district, crop;

CREATE OR REPLACE VIEW v_exchange_corridor_kpis AS
SELECT
  from_upazila,
  to_upazila,
  crop,
  SUM(tons) AS total_tons,
  AVG(distance_km) AS avg_distance_km,
  AVG(transport_cost_per_kg_tk) AS avg_freight_tk_per_kg
FROM agros_exchange_transfers
WHERE status IN ('matched', 'dispatched', 'completed')
GROUP BY from_upazila, to_upazila, crop;
