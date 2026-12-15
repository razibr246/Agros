import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAgriKnowledgeGraph,
  queryGraphNeighborhood,
  toNeo4jCypher,
} from './agriGraph.js';

test('buildAgriKnowledgeGraph builds crop, disease, lot, and transfer nodes/edges', () => {
  const graph = buildAgriKnowledgeGraph({
    crops: [{ id: 'rice', name: 'Boro Rice', diseases: ['neck_blast', 'brown_spot'] }],
    lots: [{ id: 'L1', upazila: 'Godagari', district: 'Rajshahi', crop: 'rice', grade: 'A', quantityKg: 500, status: 'available' }],
    transfers: [{ fromUpazila: 'Godagari', toUpazila: 'Dhaka', crop: 'rice', tons: 5, distanceKm: 256, status: 'matched' }],
  });
  assert.ok(graph.nodes.length >= 6);
  assert.ok(graph.edges.some((e) => e.type === 'AFFECTED_BY'));
  assert.ok(graph.edges.some((e) => e.type === 'TRANSFERS_TO'));

  const hood = queryGraphNeighborhood(graph, 'upazila:Godagari', 2);
  assert.ok(hood.nodeIds.includes('lot:L1'));
  assert.ok(hood.nodeIds.includes('upazila:Dhaka'));

  const cypher = toNeo4jCypher(graph);
  assert.match(cypher, /MERGE \(n:Upazila/);
  assert.match(cypher, /\[:TRANSFERS_TO\]/);
});
