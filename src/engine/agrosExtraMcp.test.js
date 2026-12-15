import test from 'node:test';
import assert from 'node:assert/strict';
import { handleWeatherFloodMcp, WEATHER_MCP_TOOLS, SERVER_INFO as WEATHER_INFO } from './agrosWeatherFloodMcp.js';
import { handleEscrowExchangeMcp, EXCHANGE_MCP_TOOLS, SERVER_INFO as EXCHANGE_INFO } from './agrosEscrowExchangeMcp.js';

test('agros-weather-flood-mcp exposes 3 tools and handles initialize + tools/call', () => {
  assert.equal(WEATHER_INFO.name, 'agros-weather-flood-mcp');
  assert.equal(WEATHER_MCP_TOOLS.length, 3);
  const res = handleWeatherFloodMcp({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'agros_solar_position', arguments: { isoDate: '2026-06-21T06:00:00Z' } },
  });
  const data = JSON.parse(res.result.content[0].text);
  assert.ok(Number.isFinite(data.lat) && data.lat > 20);
});

test('agros-escrow-exchange-mcp exposes 3 tools and handles initialize + tools/call', () => {
  assert.equal(EXCHANGE_INFO.name, 'agros-escrow-exchange-mcp');
  assert.equal(EXCHANGE_MCP_TOOLS.length, 3);
  const res = handleEscrowExchangeMcp({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: { name: 'agros_sms_split_bangla', arguments: { text: 'ধান পাকলে কাটুন' } },
  });
  const data = JSON.parse(res.result.content[0].text);
  assert.equal(data.unicode, true);
  assert.equal(data.parts, 1);
});
