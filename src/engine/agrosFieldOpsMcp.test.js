import test from 'node:test';
import assert from 'node:assert/strict';
import {
  handleOpsMcp,
  OPS_TOOLS,
  OPS_RESOURCES,
  OPS_PROMPTS,
  SERVER_INFO,
} from './agrosFieldOpsMcp.js';

const rpc = (method, params, id = 1) => handleOpsMcp({ jsonrpc: '2.0', id, method, params });

test('agrosFieldOpsMcp initialize advertises tools, resources, and prompts', () => {
  const res = rpc('initialize', { protocolVersion: '2025-06-18' }).result;
  assert.equal(res.protocolVersion, '2025-06-18');
  assert.equal(res.serverInfo.name, SERVER_INFO.name);
  assert.ok(res.capabilities.tools);
  assert.ok(res.capabilities.resources);
  assert.ok(res.capabilities.prompts);
  assert.equal(handleOpsMcp({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
});

test('agrosFieldOpsMcp tools/list and tools/call execute cold-chain, hub ranking, credit, geo & DAE tools', () => {
  const list = rpc('tools/list').result.tools;
  assert.equal(list.length, OPS_TOOLS.length);

  const q10 = JSON.parse(rpc('tools/call', { name: 'agros_cold_chain_q10', arguments: { cropId: 'tomato', tempC: 4, tripHours: 18 } }).result.content[0].text);
  assert.equal(q10.safeToArrive, true);
  assert.ok(q10.remainingHours > 100);

  const breaker = JSON.parse(rpc('tools/call', {
    name: 'agros_spot_vs_storage',
    arguments: { quantityKg: 500, costFloorTk: 22, spotOfferTk: 16, pooledNetTk: 34, storageTariffTk: 6, expectedPostStorageTk: 44 },
  }).result.content[0].text);
  assert.equal(breaker.spotBlocked, true);
  assert.ok(breaker.deltaPiVsSpotTk > 0);

  const hubs = JSON.parse(rpc('tools/call', {
    name: 'agros_rank_buyer_hubs',
    arguments: { cropId: 'tomato', quantityKg: 1000, grade: 'A', basePriceTk: 38 },
  }).result.content[0].text);
  assert.equal(hubs.ranked.length, 4);
  assert.ok(hubs.ranked[0].netTkPerKg >= hubs.ranked[1].netTkPerKg);

  const credit = JSON.parse(rpc('tools/call', {
    name: 'agros_underwrite_credit',
    arguments: { grade: 'A', verifiedIdentity: true, climateRiskOk: true, collateralValueTk: 40000, marketLinked: true },
  }).result.content[0].text);
  assert.ok(credit.creditScore >= 300 && credit.creditScore <= 850);
  assert.ok(credit.maxLoanTk >= 2000 && credit.maxLoanTk <= 50000);

  const upz = JSON.parse(rpc('tools/call', { name: 'agros_lookup_upazila', arguments: { upazila: 'Godagari' } }).result.content[0].text);
  assert.equal(upz.found, true);
  assert.equal(upz.district.en, 'Rajshahi');

  const dae = JSON.parse(rpc('tools/call', { name: 'agros_dae_control', arguments: { crop: 'rice', name: 'bph', season: 'aman' } }).result.content[0].text);
  assert.equal(dae.found, true);

  const badArgs = rpc('tools/call', { name: 'agros_cold_chain_q10', arguments: { cropId: 'tomato', extra: 1 } });
  assert.equal(badArgs.result.isError, true);
});

test('agrosFieldOpsMcp resources and prompts list and resolve cleanly', () => {
  const resList = rpc('resources/list').result.resources;
  assert.equal(resList.length, OPS_RESOURCES.length);

  const divRead = JSON.parse(rpc('resources/read', { uri: 'agros://bd/divisions' }).result.contents[0].text);
  assert.equal(divRead.divisions.length, 8);

  const promptList = rpc('prompts/list').result.prompts;
  assert.equal(promptList.length, OPS_PROMPTS.length);

  const prompt = rpc('prompts/get', { name: 'farmer_triage_brief', arguments: { upazila: 'Godagari', crop: 'boro' } }).result;
  assert.ok(prompt.messages[0].content.text.includes('Godagari'));
});
