// Agros Agronomy & National Exchange Graph Schema (Neo4j / Cypher)
CREATE CONSTRAINT agros_upazila_id IF NOT EXISTS FOR (u:Upazila) REQUIRE u.id IS UNIQUE;
CREATE CONSTRAINT agros_crop_id IF NOT EXISTS FOR (c:Crop) REQUIRE c.id IS UNIQUE;
CREATE CONSTRAINT agros_lot_id IF NOT EXISTS FOR (l:HarvestLot) REQUIRE l.id IS UNIQUE;
CREATE CONSTRAINT agros_disease_id IF NOT EXISTS FOR (d:Disease) REQUIRE d.id IS UNIQUE;

// Example Surplus -> Deficit Exchange & Disease-Host Traversal
// MATCH (u:Upazila)-[:PRODUCES]->(l:HarvestLot)-[:OF_CROP]->(c:Crop)-[:AFFECTED_BY]->(d:Disease)
// RETURN u.name, c.name, d.name, sum(l.quantityKg) AS totalKg;
