// Pure Agronomy & Seed-to-Sale Knowledge Graph + Neo4j Cypher Exporter.
// Models Crop -> Disease/Pest -> Control and Upazila -> Road/Hub -> Market relationships
// for Graph RAG context expansion and Neo4j/ArangoDB persistence.

export function buildAgriKnowledgeGraph({ lots = [], transfers = [], crops = [] } = {}) {
  const nodes = new Map();
  const edges = [];

  const addNode = (id, label, props = {}) => {
    if (!nodes.has(id)) nodes.set(id, { id, label, ...props });
  };

  const addEdge = (from, type, to, props = {}) => {
    edges.push({ from, type, to, ...props });
  };

  for (const c of crops) {
    const cId = `crop:${c.id}`;
    addNode(cId, 'Crop', { name: c.name ?? c.id });
    for (const d of c.diseases ?? []) {
      const dId = `disease:${d}`;
      addNode(dId, 'Disease', { name: d });
      addEdge(cId, 'AFFECTED_BY', dId);
    }
  }

  for (const lot of lots) {
    const uId = `upazila:${lot.upazila}`;
    const cId = `crop:${lot.crop}`;
    const lId = `lot:${lot.id}`;
    addNode(uId, 'Upazila', { name: lot.upazila, district: lot.district });
    addNode(cId, 'Crop', { name: lot.crop });
    addNode(lId, 'HarvestLot', { grade: lot.grade, quantityKg: lot.quantityKg, status: lot.status });
    addEdge(uId, 'PRODUCES', lId);
    addEdge(lId, 'OF_CROP', cId);
  }

  for (const tr of transfers) {
    const fromId = `upazila:${tr.fromUpazila}`;
    const toId = `upazila:${tr.toUpazila}`;
    addNode(fromId, 'Upazila', { name: tr.fromUpazila });
    addNode(toId, 'Upazila', { name: tr.toUpazila });
    addEdge(fromId, 'TRANSFERS_TO', toId, {
      crop: tr.crop,
      tons: tr.tons,
      distanceKm: tr.distanceKm,
      status: tr.status,
    });
  }

  return {
    nodes: Array.from(nodes.values()),
    edges,
  };
}

export function queryGraphNeighborhood(graph, startId, maxDepth = 2) {
  const adj = new Map();
  for (const e of graph.edges) {
    if (!adj.has(e.from)) adj.set(e.from, []);
    if (!adj.has(e.to)) adj.set(e.to, []);
    adj.get(e.from).push({ node: e.to, edge: e });
    adj.get(e.to).push({ node: e.from, edge: e });
  }

  const visited = new Set([startId]);
  const queue = [{ id: startId, depth: 0 }];
  const reachedEdges = [];

  while (queue.length > 0) {
    const { id, depth } = queue.shift();
    if (depth >= maxDepth) continue;
    for (const next of adj.get(id) ?? []) {
      reachedEdges.push(next.edge);
      if (!visited.has(next.node)) {
        visited.add(next.node);
        queue.push({ id: next.node, depth: depth + 1 });
      }
    }
  }

  return {
    nodeIds: Array.from(visited),
    edges: reachedEdges,
  };
}

export function toNeo4jCypher(graph) {
  const lines = [];
  for (const n of graph.nodes) {
    const props = JSON.stringify({ id: n.id, ...n }).replace(/"([A-Za-z0-9_]+)":/g, '$1:');
    lines.push(`MERGE (n:${n.label} {id: ${JSON.stringify(n.id)}}) SET n += ${props};`);
  }
  for (const e of graph.edges) {
    lines.push(
      `MATCH (a {id: ${JSON.stringify(e.from)}}), (b {id: ${JSON.stringify(e.to)}}) MERGE (a)-[:${e.type}]->(b);`,
    );
  }
  return lines.join('\n');
}
