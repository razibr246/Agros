// Standalone Agros RAG, Lakehouse, OCR & Analytics MCP Server (MCP 2025-06-18 / JSON-RPC 2.0).
// Exposes 6 deterministic read-only tools over Contextual+Semantic RAG, SRDI OCR,
// Apache Iceberg Lakehouse manifests, Knowledge Graph Cypher, Vega-Lite specs, and PDF 1.4 briefs.

import { buildContextualChunk, semanticSplitDocument } from './contextualRag.js';
import { parseSoilCardOcrText } from './soilCardOcr.js';
import { buildIcebergSnapshotManifest } from './lakehouseManifest.js';
import { buildQ10SpoilageVegaSpec } from './vizSpecs.js';
import { buildAgriKnowledgeGraph, toNeo4jCypher } from './agriGraph.js';
import { buildPdf14Document } from './pdfReport.js';

export const SERVER_INFO = {
  name: 'agros-climate-rag-mcp',
  title: 'Agros RAG, OCR, Lakehouse & Analytics MCP Server',
  version: '1.0.0',
};

export const RAG_MCP_TOOLS = [
  {
    name: 'agros_semantic_chunk_doc',
    title: 'Contextual + Variable/Semantic Document Chunker',
    description: 'Split agronomy text into variable-length semantic chunks with Anthropic-style context headers.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['text'],
      properties: {
        text: { type: 'string', minLength: 10 },
        source: { type: 'string' },
        crop: { type: 'string' },
        upazila: { type: 'string' },
      },
    },
    run: ({ text, source = 'Agros KB', crop = '', upazila = '' }) => {
      const parts = semanticSplitDocument(text);
      return {
        chunkCount: parts.length,
        chunks: parts.map((en, i) => buildContextualChunk({ id: `chunk_${i + 1}`, source, crop, upazila, en })),
      };
    },
  },
  {
    name: 'agros_ocr_soil_card',
    title: 'SRDI Soil Health Card OCR Parser',
    description: 'Normalize Bangla/English OCR text from SRDI soil cards into structured pH, OM%, N, P, K fields.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['rawText'],
      properties: { rawText: { type: 'string', minLength: 2 } },
    },
    run: ({ rawText }) => parseSoilCardOcrText(rawText),
  },
  {
    name: 'agros_lakehouse_manifest',
    title: 'Apache Iceberg v2 Snapshot Manifest',
    description: 'Build an Apache Iceberg v2 partitioned manifest for climate or harvest-lot records.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['records'],
      properties: {
        table: { type: 'string' },
        records: { type: 'array' },
      },
    },
    run: ({ table = 'harvest_lots_iceberg', records = [] }) => buildIcebergSnapshotManifest({ table, records }),
  },
  {
    name: 'agros_vega_q10_spec',
    title: 'Vega-Lite v5 Q10 Cold-Chain Spec',
    description: 'Generate a declarative Vega-Lite v5 JSON chart spec for Q10 crop shelf-life decay.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['cropId', 'points'],
      properties: {
        cropId: { type: 'string' },
        points: { type: 'array' },
      },
    },
    run: ({ cropId, points }) => buildQ10SpoilageVegaSpec({ cropId, points }),
  },
  {
    name: 'agros_agri_graph_cypher',
    title: 'Agronomy Knowledge Graph & Neo4j Cypher',
    description: 'Build a Crop-Disease-Lot-Upazila knowledge graph and export Neo4j Cypher statements.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        crops: { type: 'array' },
        lots: { type: 'array' },
        transfers: { type: 'array' },
      },
    },
    run: (args) => {
      const graph = buildAgriKnowledgeGraph(args);
      return { nodes: graph.nodes.length, edges: graph.edges.length, cypher: toNeo4jCypher(graph) };
    },
  },
  {
    name: 'agros_pdf_brief_bytes',
    title: 'Offline PDF 1.4 Brief Generator',
    description: 'Generate a standards-compliant PDF 1.4 brief document from title and lines.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'lines'],
      properties: {
        title: { type: 'string' },
        lines: { type: 'array', items: { type: 'string' } },
      },
    },
    run: ({ title, lines }) => {
      const pdf = buildPdf14Document({ title, lines });
      return { bytes: pdf.length, header: pdf.slice(0, 8), pdf };
    },
  },
];

for (const t of RAG_MCP_TOOLS) {
  t.annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
}

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const err = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export function handleClimateRagMcp(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return err(msg?.id, -32600, 'Invalid JSON-RPC 2.0 request');
  }
  const { id, method, params = {} } = msg;
  if (id === undefined) return null;

  if (method === 'initialize') {
    return ok(id, {
      protocolVersion: '2025-06-18',
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER_INFO,
    });
  }
  if (method === 'ping') return ok(id, {});
  if (method === 'tools/list') {
    return ok(id, {
      tools: RAG_MCP_TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({
        name, title, description, inputSchema, annotations,
      })),
    });
  }
  if (method === 'tools/call') {
    const tool = RAG_MCP_TOOLS.find((t) => t.name === params?.name);
    if (!tool) return err(id, -32602, `Unknown tool: ${params?.name}`);
    const data = tool.run(params?.arguments ?? {});
    return ok(id, { content: [{ type: 'text', text: JSON.stringify(data) }] });
  }
  return err(id, -32601, `Method not found: ${method}`);
}
