// The app data a farmer's Chakra Agent turn carries, built in Node from the committed demo, climate and soil files, so
// scripts/build/evidence.mjs can put the same questions to the offline engine and the live agent. The context mirrors
// ctxFor in src/voice/voice.test.js (demo farmer, the "dry" demo weather, day 30 of the chosen crop); the payload mirrors
// src/components/chakra/useChakra.js (snapshot sections, the knowledge pack and the retrieved passages).
import { readFileSync } from 'node:fs';
import { makeClimate } from '../../src/engine/climate.js';
import { decide } from '../../src/engine/decision.js';
import { recommendRotation } from '../../src/engine/rotation.js';
import { cropStage, waterAdvice, DEMO_SCENARIOS } from '../../src/engine/water.js';
import { findHotspots } from '../../src/engine/cluster.js';
import { makeUnion } from '../../src/engine/world.js';
import { buildDemo, DEMO_TODAY, upazilaOfUnion } from '../../src/data/demo.js';
import { farmerSnapshot } from '../../src/voice/snapshot.js';
import { knowledgePack } from '../../src/engine/knowledge.js';
import { searchRAG } from '../../src/engine/chakraLLM.js';
import { UPAZILAS } from '../../src/data/upazilas.js';

const readJson = (f) => JSON.parse(readFileSync(new URL(`../../src/data/${f}`, import.meta.url)));
const demo = buildDemo();

export function farmerContext(farmerId) {
  const farmer = demo.farmers.find((f) => f.id === farmerId);
  const upz = upazilaOfUnion(farmer.union);
  const clim = makeClimate(readJson(`climate/climate_${upz.id}.json`));
  const soilFile = readJson(`soil/soil_${upz.id}.json`);
  const soilData = { provenance: soilFile.provenance, unions: soilFile.unions };
  const unionsAll = Object.fromEntries(demo.unions.map((u) => [u.id, makeUnion(clim, { ...demo }, u.id, [])]));
  const soil = soilData.unions[farmer.union];
  const decision = decide({ clim, soil, plot: farmer, union: unionsAll[farmer.union], priorities: [] });
  const chosen = decision.rec;
  const rotation = recommendRotation({ clim, soil, plot: farmer, chosen, priorities: [] });
  const weather = DEMO_SCENARIOS.dry;
  const stage = cropStage(chosen.crop, 30);
  const water = waterAdvice({ crop: chosen.crop, stage, rain7: weather.rain7, rainNext3: weather.rainNext3, tmax: weather.tmax, fieldCheck: null });
  const s = { priorities: [], pick: null, requests: demo.requests, advisories: [], escalations: [], officerUnion: farmer.union };
  const ctx = { s, farmer, farmers: demo.farmers, farmerOf: (id) => demo.farmers.find((f) => f.id === id), decision, chosen, rotation, soil, water, weather, stage, daysAfter: 30, liveWeather: false, myAdvisories: [], confirmedPlan: null, today: DEMO_TODAY, unionsAll, hotspots: findHotspots(s.requests) };
  const snap = farmerSnapshot(ctx, { clim, soilData, unions: demo.unions });
  return { ctx, snap, upazila: UPAZILAS[upz.id] };
}

// The data object useChakra.js sends with a farmer's question (crew findings and agent tasks left empty).
export function agentData({ ctx, snap, upazila }, question) {
  const data = { farmer: snap.farmer, plan: snap.plan, today: snap.today, soil: snap.soil, rotation: snap.rotation, requests: snap.requests, advisories: snap.advisories, compare: snap.compare, crew_findings: [] };
  const pack = knowledgePack({ options: ctx.decision?.options, chosen: ctx.chosen, soil: ctx.soil, cropNow: ctx.chosen.crop.id, cases: [], farmer: ctx.farmer, upazila });
  Object.assign(data, pack.sections);
  const rag = searchRAG(question, { topK: 3 });
  const cited = searchRAG(question, { topK: 8, threshold: 2 }).filter((h) => h.type === 'cited' && !rag.some((x) => x.id === h.id)).slice(0, 2);
  const hits = [...rag, ...cited];
  if (hits.length) data.rag_context = hits.map((h) => ({ id: h.id, type: h.type, title: h.title, bn: h.bn, en: h.en, score: h.score, ...(h.metadata?.cite ? { cite: h.metadata.cite } : {}) }));
  return data;
}
