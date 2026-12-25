// The tools Agros offers to MCP clients (api/mcp.js over HTTP, scripts/mcp/agros-stdio.mjs locally). Every tool is
// read-only and answers from data committed in this repository, each answer carrying where it came from and when.
// Nothing here reaches a database, a shell or the file system, and nothing is sent anywhere. Tested in
// mcp.test.js. Add a tool only with its source, a schema and a test.
import MARKET from '../data/market/market_dhaka.json' with { type: 'json' };
import HARVEST from '../data/models/harvest_model.json' with { type: 'json' };
import { BD_SUPPORT, CHECKED as SUPPORT_CHECKED } from '../data/support/bd_support.js';
import { controlFor, entriesFor, imageOnly, BAMIS_FETCHED } from './diseaseControl.js';
import { harvestBrief, bestCrops } from './harvestRecords.js';
import { askSupport } from './support.js';
import { postHarvestLoss, STAGES } from './postHarvest.js';
import { registrySummary } from './mcpRegistry.js';
import { q10ShelfLife } from './coldChain.js';
import { getUpazilaInfo } from './bdGeo.js';
import { MODEL_FOR } from './cropModels.js';
import { solutionFor, solutionInText, solvedProblems } from './cropSolution.js';

const DAY = 864e5;
const CROP = { type: 'string', pattern: '^[a-z_0-9]{2,30}$', description: 'crop key, e.g. rice, wheat, potato, jute, mustard, lentil' };

const daeOut = (e) => e && {
  ...e,
  note: 'The DAE page\'s own words (Bangla). Doses and product names are DAE\'s; check the label and ask the local agriculture officer before spraying. Not yet checked against the page by a person.',
};

export const TOOLS = [
  {
    name: 'get_dae_control',
    title: 'DAE control advice for a crop disease or pest',
    description: 'What Bangladesh\'s Department of Agricultural Extension (BAMIS pages) says about one disease or pest on one crop: weather that favours it, control measures (common name, dose, trade name) and crop stages attacked, word for word with the page URL. Name may be English (brown_spot, bph, stem_borer, aphid ...) or the Bangla name. Returns found:false when DAE has no text for it.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['crop', 'name'],
      properties: { crop: CROP, name: { type: 'string', minLength: 2, maxLength: 60 }, season: { type: 'string', enum: ['aus', 'aman', 'boro'], description: 'rice season, optional' } } },
    run: ({ crop, name, season }) => {
      const e = controlFor(crop, name, { season });
      return e ? { found: true, ...daeOut(e) } : { found: false, crop, name, pictureOnly: imageOnly(crop).map((x) => x.name), source: 'DAE BAMIS', fetched: BAMIS_FETCHED };
    },
  },
  {
    name: 'get_crop_solution',
    title: 'What to do about a crop problem, with and without a medicine',
    description: 'The farming steps for one disease or pest on one crop (what to do now and for the next crop), in Bangla and English, checked against the Bangladesh government guide Krishoker Janala and the BARI handbook, with links. `medicine` holds the active ingredients the guide names for that problem, with `medicineRules` that must be said with them; never a brand or a dose, and the agriculture officer confirms the problem first. Without a name, lists the problems it covers for the crop.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['crop'], properties: { crop: CROP, name: { type: 'string', minLength: 2, maxLength: 60, description: 'the problem in English or Bangla, e.g. late_blight, ব্লাস্ট' } } },
    run: ({ crop, name }) => {
      const s = name ? solutionFor(crop, String(name).toLowerCase().replace(/[\s-]+/g, '_')) ?? solutionInText(name, crop) : null;
      return s ? { found: true, ...s } : { found: false, crop, name: name ?? null, covered: solvedProblems().filter((x) => x.crop === (MODEL_FOR[crop] ?? crop)).map((x) => x.id) };
    },
  },
  {
    name: 'list_dae_problems',
    title: 'Diseases and pests DAE lists for a crop',
    description: 'The diseases and pests the DAE BAMIS pages list for a crop, split into those with text advice and those the page shows only as a picture.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['crop'], properties: { crop: CROP, season: { type: 'string', enum: ['aus', 'aman', 'boro'] } } },
    run: ({ crop, season }) => ({
      crop, withText: entriesFor(crop, { season }).map((e) => ({ id: e.id, kind: e.kind, name: e.name, url: e.url })),
      pictureOnly: imageOnly(crop).map((x) => ({ name: x.name, url: x.url })), source: 'DAE BAMIS', fetched: BAMIS_FETCHED,
    }),
  },
  {
    name: 'get_dhaka_market_prices',
    title: 'DAM weekly retail prices, Dhaka',
    description: 'Weekly average retail prices in four Dhaka city markets from the Department of Agricultural Marketing (DAM) report the app last read, with the week they belong to and how old they are. These are not live prices and not farm-gate prices.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { item: { type: 'string', maxLength: 40, description: 'part of an item name in English or Bangla, e.g. rice, potato, পেঁয়াজ; omit for all' } } },
    run: ({ item } = {}, { now = Date.now() } = {}) => {
      const q = String(item ?? '').trim().toLowerCase();
      const items = MARKET.items.filter((x) => !q || x.key.includes(q) || x.en.toLowerCase().includes(q) || x.bn.includes(q));
      const ageDays = Math.floor((now - Date.parse(MARKET.week)) / DAY);
      return {
        week: MARKET.week, ageDays, current: ageDays <= 14,
        warning: ageDays > 14 ? `These prices are from the week of ${MARKET.week}, ${ageDays} days old; check today's price before selling.` : null,
        market: 'Dhaka city retail (four markets)', currency: 'BDT', items, provenance: MARKET.provenance,
      };
    },
  },
  {
    name: 'get_harvest_record',
    title: 'National harvest record for a crop',
    description: 'Bangladesh\'s national yield record for a crop from FAOSTAT (good and bad years against the crop\'s own trend, the latest yield and the worst years with their weather). National, not a field or upazila forecast.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['crop'], properties: { crop: CROP } },
    run: ({ crop }) => {
      const b = harvestBrief(HARVEST, crop);
      return b ? { found: true, ...b, scope: 'Bangladesh, national', source: HARVEST.provenance } : { found: false, crop, known: Object.keys(HARVEST.crops) };
    },
  },
  {
    name: 'best_crops_by_record',
    title: 'Crops with the steadiest national harvests',
    description: 'Crops whose national yields (FAOSTAT) had the fewest bad years, optionally for one season. A national record, not advice for a particular field.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { season: { type: 'string', maxLength: 20 } } },
    run: ({ season } = {}) => ({ crops: bestCrops(HARVEST, season || undefined).slice(0, 10), scope: 'Bangladesh, national', source: HARVEST.provenance }),
  },
  {
    name: 'find_support_programmes',
    title: 'Government support for farmers',
    description: 'Bangladesh government programmes (subsidies, cards, loans, insurance, training) matching a question, each with its rules, its source URL and the date it was last checked by hand. A pilot, announced or ended programme is labelled as such.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['query'], properties: { query: { type: 'string', minLength: 2, maxLength: 200 } } },
    run: ({ query }) => ({ checked: SUPPORT_CHECKED, matches: askSupport(query, BD_SUPPORT, 3).map((m) => m.p ?? m) }),
  },
  {
    name: 'calculate_postharvest_loss',
    title: 'Post-harvest loss from weighed steps',
    description: `Loss at each post-harvest step and over the whole chain, from weights the user measured (kg in and kg out per step, in order). Steps: ${STAGES.join(', ')}. For drying, give moisture % before and after: weight lost as water is not counted as crop lost (without them that step's loss is left unknown). Pure arithmetic over the user's numbers.`,
    inputSchema: { type: 'object', additionalProperties: false, required: ['steps'], properties: { steps: { type: 'array', minItems: 1, maxItems: 12, items: {
      type: 'object', additionalProperties: false, required: ['stage', 'kgIn', 'kgOut'],
      properties: { stage: { type: 'string', enum: STAGES }, kgIn: { type: 'number', minimum: 0, maximum: 1e9 }, kgOut: { type: 'number', minimum: 0, maximum: 1e9 },
        moistureInPct: { type: 'number', minimum: 0, maximum: 99.9, description: 'drying only: grain moisture % before' },
        moistureOutPct: { type: 'number', minimum: 0, maximum: 99.9, description: 'drying only: grain moisture % after' } } } } } },
    run: ({ steps }) => postHarvestLoss(steps),
  },
  {
    name: 'list_data_connections',
    title: 'Outside data servers Agros knows',
    description: 'The outside MCP servers Agros has checked, which are switched on, which need a person\'s approval and which are off (paid, or another country\'s data), with what each check actually found.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    run: () => ({ servers: registrySummary() }),
  },
  {
    name: 'check_cold_chain_shelf_life',
    title: 'Q10 cold-chain shelf life and transit risk',
    description: 'Estimate remaining crop shelf life in hours using Q10 temperature-decay physics at a given transit temperature (Celsius) and trip duration (hours), plus whether cold storage is recommended.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['crop', 'tempC', 'tripHours'],
      properties: {
        crop: CROP,
        tempC: { type: 'number', minimum: -5, maximum: 50 },
        tripHours: { type: 'number', minimum: 0, maximum: 2000 },
      },
    },
    run: ({ crop, tempC, tripHours }) => ({
      crop,
      ...q10ShelfLife({ cropId: crop, tempC, tripHours }),
      source: 'Agros Q10 post-harvest model',
    }),
  },
  {
    name: 'lookup_bd_upazila',
    title: 'Bangladesh upazila metadata and primary crops',
    description: 'Look up a Bangladesh upazila by English name (e.g. Godagari, Dhamrai, Dacope, Gowainghat) to get its division, district, BBS code, area in km2, primary crops, and official upazila portal URL from committed repository data.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['upazila'],
      properties: { upazila: { type: 'string', minLength: 2, maxLength: 60 } },
    },
    run: ({ upazila }) => {
      const info = getUpazilaInfo(upazila);
      return info ? { found: true, ...info, source: 'BBS / committed upazilas_bd.json' } : { found: false, upazila, source: 'BBS / committed upazilas_bd.json' };
    },
  },
];

for (const t of TOOLS) t.annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
