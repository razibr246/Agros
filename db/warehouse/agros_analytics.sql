-- Agros Analytical Data Warehouse Views (PostgreSQL / DuckDB / BigQuery-compatible Analytical Layer)
-- Aggregates national harvest lots, Q10 spoilage exposure, and escrow health KPIs.

CREATE OR REPLACE VIEW v_upazila_crop_supply AS
SELECT
  upazila_id,
  district_id,
  crop_id,
  COUNT(*) AS lot_count,
  SUM(quantity_kg) AS total_kg,
  AVG(farm_gate_price_tk) AS avg_farm_gate_tk,
  AVG(traditional_retail_tk) AS avg_retail_tk,
  MIN(shelf_life_hours) AS min_shelf_life_hours
FROM agros_harvest_lots
WHERE quantity_kg > 0
GROUP BY upazila_id, district_id, crop_id;

CREATE OR REPLACE VIEW v_escrow_health_kpis AS
SELECT
  escrow_status,
  delivery_tier,
  COUNT(*) AS order_count,
  SUM(quantity_kg) AS total_kg,
  SUM(total_tk) AS total_volume_tk,
  AVG(farmer_share_pct) AS avg_farmer_share_pct,
  AVG(buyer_rating) FILTER (WHERE buyer_rating IS NOT NULL) AS avg_rating
FROM agros_orders
GROUP BY escrow_status, delivery_tier;
