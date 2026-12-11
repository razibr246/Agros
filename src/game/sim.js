// The simulation for "মাঠের মানুষ": the farmer walking and running about the farm, the 18 plots, the season's
// challenges with Agros's warnings, the storm's safe zone and the market. No drawing here; the 3D stage reads
// the state every frame and turns the events in `g.out` into sound, particles and HUD messages.
import { DAY, PLOT, GAP, FCOLS, FROWS, FIELD_W, FIELD_D, REGIONS, QUESTS } from './regions.js';
import { layoutFor, resolve, inWater } from './layout.js';
import { surfaceAt, FOOTING, approach } from './footing.js';
import { PLACES, spot } from './places.js';
import { num } from '../engine/dates.js';
import { officeOf, initOffice } from './office.js';
import { initVillage, stepVillage, marketMult, fillOrder, wateredBeforeRain } from './village.js';

const CELL = PLOT + GAP;
export const plotCenter = (c, r) => [-FIELD_W / 2 + PLOT / 2 + c * CELL, -FIELD_D / 2 + PLOT / 2 + r * CELL];
export const STATIONS = ['shed', 'water', 'market', 'kiosk', 'office']; // office: the agriculture office (office.js)
const ACT_TIME = { plant: 0.7, water: 0.9, harvest: 2.15, spray: 1, clear: 0.6, pump: 1.1, sell: 0.9, wipe: 2.4, phone: 2.8, adjust: 2.2, wave: 1.8, greet: 1.8, soilcheck: 2.2 };
const rand = (a, b) => a + Math.random() * (b - a);

// Bangla genitive: পোকা → পোকার, শূকর → শূকরের.
export const gen = (w) => (/[ািীুূৃেৈোৌঅআইঈউঊএঐওঔ]$/.test(w) ? `${w}র` : `${w}ের`);
const cap = (w) => w[0].toUpperCase() + w.slice(1);
// Scripted learning-game alerts, worded for the region's storm and pest.
const ALERT = (R) => ({
  heatSoon: { tone: 'warn', title: { bn: 'খেলার তাপ-সতর্কতা', en: 'Game heat warning' }, body: { bn: 'খেলার তাপ-পর্ব কিছুক্ষণের মধ্যে শুরু হবে। শুকিয়ে যাওয়া চারায় পানি দিন।', en: 'The game’s heat event begins soon. Water any seedlings that dry out.' } },
  heatOn: { tone: 'hot', title: { bn: 'খেলার তাপ-পর্ব চলছে', en: 'Game heat event' }, body: { bn: 'খেলার জমি দ্রুত শুকাচ্ছে। শুকনো জমি খুঁজতে সিমুলেটেড মানচিত্র খুলুন (N)।', en: 'Game plots are drying quickly. Open the simulated map (N) to spot dry plots.' } },
  heatOff: { tone: 'ok', title: { bn: 'খেলার গরম কমেছে', en: 'Game heat event has passed' }, body: { bn: 'ভালো সামলেছেন।', en: 'Well handled.' } },
  pestSoon: { tone: 'warn', title: { bn: `খেলার ${gen(R.pestWord.bn)} খবর`, en: `Game ${cap(R.pestWord.en)} report` }, body: { bn: `খেলার জগতে পাশের গ্রামে ${R.pestWord.bn} দেখা গেছে। জমিতে নজর রাখুন।`, en: `In the game, ${R.pestWord.en} are reported in the next village. Watch your plots.` } },
  pestOn: { tone: 'hot', title: { bn: `খেলার জমিতে ${R.pestWord.bn}!`, en: `Game plot: ${cap(R.pestWord.en)}!` }, body: { bn: 'আক্রান্ত খেলার জমিতে দাঁড়িয়ে ব্যবস্থা নিন — দেরি হলে পাশের জমিতে ছড়াবে।', en: 'Treat each affected game plot — the simulated outbreak spreads if you wait.' } },
  stormSoon: { tone: 'hot', title: { bn: `খেলার ${R.storm.bn} আসছে`, en: `Game event: ${R.storm.en} coming` }, body: { bn: `খেলার ঝড়ের আগে পাকা ফসল তুলে নিরাপদ বৃত্তে যান: ${R.names.safe.bn}।`, en: `Before the game storm, bring in ripe crops and reach the safe circle: ${R.names.safe.en}.` } },
  stormOn: { tone: 'hot', title: { bn: `খেলার ${R.storm.bn} শুরু`, en: `Game event: ${R.storm.en.toLowerCase()} is here` }, body: { bn: R.storm.kind === 'flood' ? 'ঢলের পানি মাঠে ঢুকছে — না কাটা ফসল ডুবে যাবে।' : 'বৃষ্টি সব জমিতে পানি দিচ্ছে — কিন্তু পাকা ফসল মাঠে থাকলে নষ্ট হবে।', en: R.storm.kind === 'flood' ? 'The flood water is pouring into the field — uncut crop will drown.' : 'The rain waters every plot — but ripe crop left out will spoil.' } },
  stormOff: { tone: 'ok', title: { bn: `খেলার ${R.storm.bn} থেমেছে`, en: `Game event: ${R.storm.en.toLowerCase()} is over` }, body: { bn: R.storm.kind === 'flood' ? 'পানি নেমে যাচ্ছে।' : 'আকাশ পরিষ্কার হচ্ছে।', en: R.storm.kind === 'flood' ? 'The water is going down.' : 'The sky is clearing.' } },
  glutSoon: { tone: 'warn', title: { bn: 'খেলার বাজারের খবর', en: 'Game market news' }, body: { bn: `খেলার বাজারে সবাই একসঙ্গে ${R.crops[R.glut].bn} তুলছে — দাম পড়ছে। কিছুক্ষণ ধরে রাখুন, অন্য ফসল আগে বেচুন।`, en: `In the game market, everyone is bringing in ${R.crops[R.glut].en.toLowerCase()} at once — the price is falling. Hold it a while and sell other crops first.` } },
  glutOff: { tone: 'ok', title: { bn: `খেলার ${gen(R.crops[R.glut].bn)} দাম ফিরেছে`, en: `Game ${R.crops[R.glut].en} prices are back` }, body: { bn: 'এখন বেচতে পারেন।', en: 'You can sell now.' } },
});

// mods: a season's strength (1 = as designed), e.g. from a real year's weather in the story campaign (src/game/saga.js).
export function createGame(id, mods = {}) {
  const R = REGIONS[id], F = R.farmer, L = layoutFor(R.world);
  const plots = [];
  for (let r = 0; r < FROWS; r++) for (let c = 0; c < FCOLS; c++) {
    const [x, z] = plotCenter(c, r);
    plots.push({ i: plots.length, c, r, x, z, crop: null, g: 0, moist: 0.35, health: 1, wilt: 0, dead: false, pests: 0, pestT: 0, fert: 0, mulch: false, last: null, repeat: false });
  }
  const seeds = Object.fromEntries(Object.keys(R.crops).map((k) => [k, 0]));
  const g = {
    id, R, F, L, S: L.S, t: 0, paused: false, ndvi: false,
    me: { x: L.S.start.x, z: L.S.start.z, yaw: 0.6, vx: 0, vz: 0, speed: 0, act: null, stamina: 1, down: 0, idle: -5, run: false },
    can: F.can, seeds, sel: Object.keys(R.crops)[0], basket: { ...seeds }, money: 150,
    count: { bought: 0, planted: 0, watered: 0, harvested: 0, sold: 0, earned: 0, pestsCleared: 0, lost: 0, hurt: 0, rotated: 0, repeats: 0, legumes: 0, eroded: 0, satViews: 0, advised: 0, waterLayer: 0, dieselSaved: 0 },
    soilHealth: 50, carbonScore: 25, xp: 0, level: 1,
    forecast: [
      { day: 1, hazard: 'heat', title: { bn: 'তাপপ্রবাহের শঙ্কা', en: 'Heat Risk' } },
      { day: 2, hazard: 'storm', title: { bn: 'কালবৈশাখী ঝড়', en: 'Storm Warning' } },
      { day: 3, hazard: 'glut', title: { bn: 'বাজারে অতিরিক্ত সরবরাহ', en: 'Market Glut' } },
    ],
    quest: 0, questStarted: false, nextQuestAt: 1.5, perks: {}, answers: [], ev: { heat: 0, storm: 0, glut: 0, done: {}, zone: null, flood: 0 },
    waitFor: null, timers: [], plots, out: [], won: false, broke: false, alerts: ALERT(R),
    home: PLACES[id], seen: [], phase: 0.06,
    mods: { heat: 1, storm: 1, pests: 1, dry: 1, ...mods },
  };
  g.out.push({ type: 'say', text: R.lines.hello });
  // the agriculture office every farmer can visit (office.js): its name on the label and its board over the door
  const off = officeOf(R.country);
  if (R.names && !R.names.office) R.names.office = off.name;
  if (g.home?.signs && !g.home.signs.office) g.home.signs.office = off.sign;
  initOffice(g);
  initVillage(g); // the haat's prices, showers, fertiliser and the neighbours' orders (village.js)
  return g;
}

const emit = (g, e) => g.out.push(e);
const say = (g, k) => emit(g, { type: 'say', text: g.R.lines[k] });
const sound = (g, s) => emit(g, { type: 'sound', s });
const fx = (g, kind, x, z) => emit(g, { type: 'fx', kind, x, z });
const at = (g, delay, fn) => g.timers.push({ at: g.t + delay, fn });
const floater = (g, text, x, z, tone) => emit(g, { type: 'float', text, x, z, tone });
export const canMax = (g) => g.F.can + (g.perks.pond ? 2 : 0);
export const priceOf = (g, k) => Math.round(g.R.crops[k].price * (1 + g.F.sellBonus) * (g.ev.glut > 0 && k === g.R.glut ? 0.35 : 1) * marketMult(g, k));
export const ripeAt = (g) => (g.perks.early ? 0.8 : 1);
const growing = (g) => g.plots.filter((p) => p.crop && !p.dead);

export const LEVELS = [
  { level: 1, xpReq: 0, title: { bn: 'শিক্ষানবিস চাষি', en: 'Apprentice Cultivator' } },
  { level: 2, xpReq: 80, title: { bn: 'দক্ষ চাষি', en: 'Skilled Cultivator' } },
  { level: 3, xpReq: 180, title: { bn: 'মৃত্তিকা সাধক', en: 'Soil Master' } },
  { level: 4, xpReq: 320, title: { bn: 'মাস্টার এগ্রোনমিস্ট', en: 'Master Agronomist' } },
];

export function gainXp(g, amount, reason) {
  if (amount <= 0) return;
  g.xp += amount;
  let newLevel = 1;
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (g.xp >= LEVELS[i].xpReq) {
      newLevel = LEVELS[i].level;
      break;
    }
  }
  if (newLevel > g.level) {
    g.level = newLevel;
    sound(g, 'levelUp');
    const lvlObj = LEVELS.find((l) => l.level === newLevel);
    emit(g, {
      type: 'toast',
      text: {
        bn: `স্তর বৃদ্ধি! ${lvlObj?.title?.bn ?? ''} (লেভেল ${newLevel})`,
        en: `Level Up! ${lvlObj?.title?.en ?? ''} (Level ${newLevel})`,
      },
    });
  }
  if (reason) {
    floater(g, { bn: `+${amount} XP`, en: `+${amount} XP` }, g.me.x, g.me.z, 'xp');
  }
}

export function plotAt(x, z) {
  const c = Math.floor((x + FIELD_W / 2 + GAP / 2) / CELL), r = Math.floor((z + FIELD_D / 2 + GAP / 2) / CELL);
  if (c < 0 || r < 0 || c >= FCOLS || r >= FROWS) return null;
  return r * FCOLS + c;
}
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// What the action button would do right now, for the on-screen prompt.
export function target(g) {
  const me = g.me;
  const pi = plotAt(me.x, me.z);
  if (pi !== null) {
    const p = g.plots[pi];
    const C = g.R.crops;
    let what;
    if (p.pests > 0) what = 'spray';
    else if (p.dead) what = 'clear';
    else if (!p.crop) what = g.seeds[g.sel] > 0 || Object.values(g.seeds).some(Boolean) ? 'plant' : 'noseed';
    else if (p.g >= ripeAt(g)) what = 'harvest';
    else if (g.can <= 0) what = 'nowater';
    else if (p.moist > 0.9) what = 'wet';
    else what = 'water';
    // what sowing here would mean for the rotation, told before the player acts: the seed plotAction would use
    const sow = g.seeds[g.sel] > 0 ? g.sel : Object.keys(g.seeds).find((k) => g.seeds[k] > 0) ?? g.sel;
    const rot = what === 'plant' && p.last ? (p.last === sow ? 'repeat' : 'rotate') : null;
    return { kind: 'plot', p, what, rot, last: p.last, crop: p.crop ? C[p.crop] : C[sow] };
  }
  let best = null;
  for (const id of STATIONS) { const s = g.S[id]; if (!s) continue; const d = dist(me, s); if (d < s.r + 1.4 && (!best || d < best.d)) best = { kind: 'station', id, d }; }
  return best;
}

// The one action button: does whatever makes sense where the farmer stands.
export function act(g) {
  const me = g.me;
  if (me.act || me.down > 0 || g.won || g.paused) return;
  const t = target(g);
  if (!t) { emit(g, { type: 'toast', text: { bn: 'এখানে করার কিছু নেই — জমি, দোকান, পানি বা হাটের কাছে যান।', en: 'Nothing to do here — go to a plot, the shop, the water or the market.' } }); return; }
  if (t.kind === 'plot') return plotAction(g, t.p);
  const s = g.S[t.id];
  me.yaw = Math.atan2(s.x - me.x, s.z - me.z);
  return useStation(g, t.id);
}

// Expressive actions / player gestures: greet/wave, wipe brow & recover stamina, soil check
export function emote(g, type) {
  const me = g.me;
  if (me.act || me.down > 0 || g.won || g.paused) return false;
  if (type === 'wipe') {
    startAct(g, 'wipe');
    me.stamina = Math.min(1, (me.stamina ?? 1) + 0.35);
    sound(g, 'rustle');
    emit(g, {
      type: 'toast',
      text: {
        bn: 'দম নিলেন — গামছা দিয়ে ঘাম মুছে দম ফিরে পেলেন (+৩৫% শক্তি)',
        en: 'Caught your breath — wiped brow and regained +35% stamina',
      },
    });
    floater(g, { bn: '+৩৫% দম', en: '+35% Stamina' }, me.x, me.z, 'ok');
    return true;
  }
  if (type === 'wave' || type === 'greet') {
    startAct(g, 'wave');
    sound(g, 'greet');
    let greetedNearby = false;
    for (const id of STATIONS) {
      const s = g.S[id]; if (!s) continue; const d = dist(me, s);
      if (d < 6.5) {
        greetedNearby = true;
        const name = g.R.names?.[id] ? (g.R.names[id].bn ? g.R.names[id] : { bn: id, en: id }) : { bn: 'প্রতিবেশী', en: 'Neighbour' };
        const reply = id === 'shed'
          ? { bn: 'রফিক ভাই: "ওয়ালাইকুমুস সালাম!"', en: 'Rafiq: "Greetings, brother!"' }
          : id === 'kiosk' || id === 'office'
          ? { bn: 'কর্মকর্তা: "নমস্কার! আসুন।"', en: 'Officer: "Welcome! Come on in."' }
          : { bn: 'সালামু আলাইকুম!', en: 'Greetings!' };
        floater(g, reply, s.x, s.z, 'ok');
        emit(g, {
          type: 'toast',
          text: {
            bn: `${name.bn}-এর সাথে শুভেচ্ছা বিনিময় করলেন!`,
            en: `Exchanged warm greetings near ${name.en}!`,
          },
        });
        break;
      }
    }
    if (!greetedNearby) {
      floater(g, { bn: 'অভিবাদন!', en: 'Hello!' }, me.x, me.z, 'ok');
    }
    return true;
  }
  if (type === 'soilcheck') {
    startAct(g, 'soilcheck');
    sound(g, 'rustle');
    const t = target(g);
    if (t?.kind === 'plot' && t.p) {
      const p = t.p;
      const moist = Math.round(p.moist * 100);
      const fert = Math.round(((p.fert ?? 0.3) / 0.6) * 100);
      emit(g, {
        type: 'toast',
        text: {
          bn: `মাটির অবস্থা: আর্দ্রতা ${moist}%, উর্বরতা ${fert}%${p.crop ? ` · ${p.crop}` : ' · ফাঁকা জমি'}`,
          en: `Soil Check: Moisture ${moist}%, Fertility ${fert}%${p.crop ? ` · ${p.crop}` : ' · Empty Plot'}`,
        },
      });
      floater(g, { bn: `আর্দ্রতা ${moist}%`, en: `Moist ${moist}%` }, p.x, p.z, 'ok');
    } else {
      const sHealth = Math.round(g.soilHealth ?? 50);
      const sMoist = Math.round(g.ev?.flood ? 85 : g.ev?.heat ? 25 : 55);
      emit(g, {
        type: 'toast',
        text: {
          bn: `মাটি পরখ: সামগ্রিক উর্বরতা ${sHealth}%, আর্দ্রতা ${sMoist}%`,
          en: `Field Soil Check: Overall Fertility ${sHealth}%, Moisture ${sMoist}%`,
        },
      });
      floater(g, { bn: `উর্বরতা ${sHealth}%`, en: `Fertility ${sHealth}%` }, me.x, me.z, 'ok');
    }
    return true;
  }
  return false;
}

function startAct(g, type, detail = {}) { g.me.act = { type, p: 0, dur: ACT_TIME[type] ?? 0.7, ...detail }; g.me.idle = 0; g.me.vx = g.me.vz = 0; g.me.speed = 0; }

function plotAction(g, p) {
  const C = g.R.crops;
  if (p.pests > 0) {
    p.pests = 0; p.pestT = 0; g.count.pestsCleared++; startAct(g, 'spray'); fx(g, 'spray', p.x, p.z); sound(g, 'spray');
    gainXp(g, 20, { bn: 'বালাই দমন', en: 'Pest Control' });
    floater(g, { bn: 'সারিয়ে তোলা হলো', en: 'Treated' }, p.x, p.z, 'ok'); return;
  }
  if (p.dead) { Object.assign(p, { crop: null, g: 0, dead: false, health: 1, wilt: 0 }); startAct(g, 'clear'); fx(g, 'dust', p.x, p.z); sound(g, 'clear'); return; }
  if (!p.crop) {
    if (g.seeds[g.sel] <= 0) { const alt = Object.keys(g.seeds).find((k) => g.seeds[k] > 0); if (alt) g.sel = alt; else { say(g, 'seeds'); emit(g, { type: 'hint', what: 'shed' }); return; } }
    g.seeds[g.sel]--; Object.assign(p, { crop: g.sel, g: 0, health: 1, wilt: 0, dead: false, mulch: !!g.perks.mulch });
    g.count.planted++; startAct(g, 'plant'); fx(g, 'plant', p.x, p.z); sound(g, 'plant');
    // rotation: the same crop again on this plot keeps its pests fed; a different one breaks their cycle
    p.repeat = p.last === p.crop;
    if (p.repeat) {
      g.count.repeats++;
      g.soilHealth = Math.max(10, g.soilHealth - 2);
    } else if (p.last) {
      g.count.rotated++;
      g.soilHealth = Math.min(100, g.soilHealth + 3);
      g.carbonScore = Math.min(100, g.carbonScore + 2);
      g.count.dieselSaved = Math.round((g.count.dieselSaved + 1.2) * 10) / 10;
      gainXp(g, 15, { bn: 'ফসলচক্র', en: 'Crop Rotation' });
    }
    floater(g, p.repeat ? { bn: `আবার ${C[p.crop].bn}: পোকা জমে উঠবে`, en: `${C[p.crop].en} again: pests build up` } : p.last ? { bn: `${C[p.crop].bn} বোনা হলো · ফসল বদল (পোকার চক্র ভাঙল)`, en: `${C[p.crop].en} sown · crop rotated (pest cycle broken)` } : { bn: `${C[p.crop].bn} বোনা হলো`, en: `${C[p.crop].en} sown` }, p.x, p.z, p.repeat ? 'bad' : 'info'); return;
  }
  if (p.g >= ripeAt(g)) {
    const k = p.crop; g.basket[k]++; g.count.harvested++; p.last = k; if (C[k].soil) g.count.legumes++;
    p.fert = C[k].soil ? Math.min(0.6, p.fert + 0.35) : Math.max(0, p.fert - (g.F.soilKeeper ? 0 : 0.1));
    if (C[k].soil) {
      g.soilHealth = Math.min(100, g.soilHealth + 4);
      g.carbonScore = Math.min(100, g.carbonScore + 3);
      g.count.dieselSaved = Math.round((g.count.dieselSaved + 2.5) * 10) / 10;
      gainXp(g, 25, { bn: 'ডাল ফসল বোনাস', en: 'Legume Bonus' });
    } else {
      gainXp(g, 10, { bn: 'ফসল তোলা', en: 'Harvest' });
    }
    const harvest = { plot: p.i, crop: k, growth: p.g, x: p.x, z: p.z };
    Object.assign(p, { crop: null, g: 0, health: 1, wilt: 0, fed: null, feed: 1, wasRipe: false });
    startAct(g, 'harvest', { harvest }); fx(g, 'harvest', p.x, p.z); sound(g, 'harvest');
    floater(g, { bn: `+১ ${C[k].bn}${C[k].soil ? ' · শিকড়ে নাইট্রোজেন সঞ্চয়' : ''}`, en: `+1 ${C[k].en}${C[k].soil ? ' · root nodules fixed N₂' : ''}` }, p.x, p.z, 'good');
    if (Math.random() < 0.35) say(g, 'harvest');
    return;
  }
  if (g.can <= 0) { say(g, 'dry'); emit(g, { type: 'hint', what: 'water' }); return; }
  if (p.moist > 0.9) { floater(g, { bn: 'মাটি এখনো ভেজা', en: 'Soil is still wet' }, p.x, p.z, 'info'); return; }
  wateredBeforeRain(g, p);
  g.can--; p.moist = 1; g.count.watered++; startAct(g, 'water'); fx(g, 'water', p.x, p.z); sound(g, 'water');
}

function useStation(g, id) {
  const s = g.S[id];
  if (id === 'shed') { emit(g, { type: 'open', panel: 'shop' }); sound(g, 'tap'); return; }
  if (id === 'office') { note(g, 'officeVisits'); emit(g, { type: 'open', panel: 'office' }); sound(g, 'tap'); return; }
  if (id === 'kiosk') { note(g, 'advised'); emit(g, { type: 'open', panel: 'kiosk' }); sound(g, 'tap'); return; }
  if (id === 'water') {
    g.can = canMax(g); startAct(g, 'pump'); sound(g, 'pump'); fx(g, 'pump', s.x, s.z);
    floater(g, { bn: 'বালতি ভরা হলো', en: 'Can refilled' }, s.x, s.z, 'info'); return;
  }
  if (id === 'market') {
    const total = Object.entries(g.basket).reduce((a, [k, n]) => a + n * priceOf(g, k), 0);
    if (!total) { emit(g, { type: 'toast', text: { bn: 'ঝুড়ি খালি — আগে পাকা ফসল তুলুন।', en: 'The basket is empty — harvest something ripe first.' } }); return; }
    g.money += total; g.count.earned += total; g.count.sold++;
    fillOrder(g);
    for (const k in g.basket) g.basket[k] = 0;
    startAct(g, 'sell'); sound(g, 'coin'); fx(g, 'coin', s.x, s.z);
    floater(g, { bn: `+${g.R.cur}${total}`, en: `+${g.R.cur}${total}` }, s.x, s.z, 'money');
  }
}

// Track learning-game views: the satellite-style map ('satViews'), the real-data Agros kiosk or phone ('advised'),
// and the simulated water-stress layer ('waterLayer'). Missions count these like any other step.
export function note(g, k) { g.count[k] = (g.count[k] ?? 0) + 1; }

export function buy(g, k, n) {
  const cost = g.R.crops[k].cost * n;
  if (g.money < cost) { emit(g, { type: 'toast', text: { bn: 'টাকা কম — আগে ফসল বিক্রি করুন।', en: 'Not enough money — sell some crop first.' } }); return false; }
  g.money -= cost; g.seeds[k] += n; g.sel = k; g.count.bought += n; sound(g, 'coin'); return true;
}

export const quizOf = (g, i = g.quest) => { const q = QUESTS[i]; return (q?.quiz && g.R.quiz[q.quiz]) || null; };

// Called by the question panel. A right answer unlocks its perk; either way the challenge then begins.
export function answerQuiz(g, ok) {
  const q = QUESTS[g.quest], Q = quizOf(g);
  g.answers.push({ id: q.id, ok });
  if (ok) {
    gainXp(g, 35, { bn: 'কৃষি জ্ঞান বৃদ্ধি', en: 'Agronomic Knowledge' });
    if (Q?.perk) {
      g.perks[Q.perk] = true;
      if (Q.perk === 'mulch') for (const p of g.plots) p.mulch = true;
      if (Q.perk === 'pond') g.can = Math.min(canMax(g), g.can + 2);
    }
  }
  g.paused = false;
  sound(g, ok ? 'good' : 'bad');
  beginEvent(g, q);
}

function startQuest(g) {
  const q = QUESTS[g.quest];
  if (!q) return;
  g.questStarted = true;
  emit(g, { type: 'quest', index: g.quest });
  if (quizOf(g)) { g.paused = true; emit(g, { type: 'open', panel: 'quiz' }); }
  else beginEvent(g, q);
}

function beginEvent(g, q) {
  const lead = g.F.alertLead, A = g.alerts;
  if (q.event === 'heat') g.waitFor = { n: 3, then: () => {
    emit(g, { type: 'alert', ...A.heatSoon }); say(g, 'heat');
    at(g, 10 + lead, () => { g.ev.heat = Math.round(30 * g.mods.heat); emit(g, { type: 'alert', ...A.heatOn }); sound(g, 'alarm'); });
  } };
  if (q.event === 'pests') g.waitFor = { n: 3, then: () => {
    emit(g, { type: 'alert', ...A.pestSoon });
    at(g, 8 + lead, () => {
      // the wave strikes a few plots at random, and every plot that grows the same crop as last time
      const free = growing(g).filter((p) => !p.pests), hit = free.sort(() => Math.random() - 0.5).slice(0, Math.max(1, Math.round(3 * g.mods.pests)));
      for (const p of free) if (p.repeat && !hit.includes(p)) hit.push(p);
      hit.forEach((p) => { p.pests = 1; p.pestT = 0; });
      g.ev.pestsLeft = true; emit(g, { type: 'alert', ...A.pestOn }); say(g, 'pest'); sound(g, 'alarm');
    });
  } };
  // The storm: a safe circle appears on the map with a countdown, like a closing zone. Be inside when it strikes.
  if (q.event === 'storm') g.waitFor = { n: 3, then: () => {
    const s = g.S.safe;
    g.ev.zone = { x: s.x, z: s.z, r: s.r, left: 30 + lead + (g.perks.warn ? 10 : 0), total: 30 + lead + (g.perks.warn ? 10 : 0) };
    emit(g, { type: 'alert', ...A.stormSoon }); say(g, 'storm'); sound(g, 'alarm');
  } };
  if (q.event === 'glut') at(g, 14, () => {
    emit(g, { type: 'alert', ...A.glutSoon });
    at(g, 4 + lead, () => { g.ev.glut = g.perks.market ? 20 : 40; });
  });
}

function questDone(g) {
  const q = QUESTS[g.quest];
  if (!q || !g.questStarted) return false;
  if (q.need) return Object.entries(q.need).every(([k, v]) => g.count[k] >= v);
  return !!g.ev.done[q.event];
}

// ---- the simulation step ----
export function update(g, dt, input) {
  if (g.paused) return;
  g.t += dt;
  if (!g.questStarted && !g.won && g.t >= g.nextQuestAt) startQuest(g);
  for (const tm of [...g.timers]) if (g.t >= tm.at) { g.timers.splice(g.timers.indexOf(tm), 1); tm.fn(); }
  if (g.waitFor && growing(g).length >= g.waitFor.n) { const w = g.waitFor; g.waitFor = null; w.then(); }
  else if (g.waitFor && !g.waitFor.told) { g.waitFor.told = true; emit(g, { type: 'toast', text: { bn: 'আগে অন্তত ৩টি জমিতে ফসল লাগান।', en: 'First get crops growing on at least 3 plots.' } }); }

  stepFarmer(g, dt, input);
  stepPlots(g, dt);
  stepEvents(g, dt);
  stepVillage(g, dt);
  stepPlaces(g);

  if (questDone(g)) {
    emit(g, { type: 'questDone', index: g.quest }); sound(g, 'good');
    g.quest++; g.questStarted = false;
    if (g.quest >= QUESTS.length) { g.won = true; g.me.act = { type: 'wave', p: 0, dur: 2.2 }; /* a calm wave at the season's end, no arms-up cheer */ say(g, 'win'); emit(g, { type: 'win' }); }
    else g.nextQuestAt = g.t + 1.5;
  }
  const nothing = !growing(g).length && !Object.values(g.seeds).some(Boolean) && !Object.values(g.basket).some(Boolean) && g.money < 6;
  if (nothing && !g.broke) { g.broke = true; emit(g, { type: 'broke' }); }
}

function stepFarmer(g, dt, input) {
  const me = g.me, F = g.F;
  if (me.down > 0) { me.down -= dt; me.speed = 0; return; }
  if (me.act) { me.act.p += dt; if (me.act.p >= me.act.dur) me.act = null; return; }
  const ix = input?.mx ?? 0, iz = input?.mz ?? 0, l = Math.min(1, Math.hypot(ix, iz));
  const wantRun = !!input?.run && l > 0.3;
  me.run = wantRun && me.stamina > 0.04;
  me.stamina = Math.max(0, Math.min(1, me.stamina + (me.run ? -0.1 : 0.18) * dt));
  // the storm wind slows anyone still out in it
  const z = g.ev.zone, outside = g.ev.storm > 0 && z && Math.hypot(me.x - z.x, me.z - z.z) > z.r;
  // A person's pace: a brisk walk of about 2 m/s and a run of 5.5–6.5 m/s (F.speed and F.run are each farmer's own
  // feel, 3.6–4.4 and 6–7.2). Faster than that a walk is no longer a walk: the legs could not keep step (humangait.js).
  // The ground under the feet (footing.js) sets how fast, and how quickly they get going and stop.
  const ground = surfaceAt(g.L, g, me.x, me.z), f = FOOTING[ground];
  me.ground = ground;
  // a brisk walk (the fast-walk setting) is still a walk: about 2.6–3 m/s, quick long steps, never a jog
  const top = (me.run ? (F.run ?? 6.8) * 0.9 : (F.speed ?? 4) * (input?.brisk ? 0.7 : 0.5)) * (outside ? 0.68 : 1) * f.top;
  // turn toward where the player steers, a person's quick turn (about 0.6 s for a half turn); a sharp turn first
  // takes the speed down (small steps round on the spot), then goes
  let align = 1;
  if (l > 0.05) {
    const want = Math.atan2(ix, iz);
    let d = want - me.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    const rate = me.speed < 1 ? 6.5 : me.run ? 4.2 : 5.5;
    const step = Math.max(-rate * dt, Math.min(rate * dt, d));
    me.yaw += step;
    me.turnRate = step / Math.max(1e-4, dt);
    me.bank = Math.max(-0.28, Math.min(0.28, -me.turnRate * dt * 8 * Math.min(1, me.speed / 3.6)));
    align = Math.max(0.15, Math.cos(Math.min(Math.PI / 2, Math.abs(d - step))));
  }
  const tx = l > 0.05 ? (ix / Math.max(l, 1e-6)) * top * l * align : 0, tz = l > 0.05 ? (iz / Math.max(l, 1e-6)) * top * l * align : 0;
  [me.vx, me.vz] = approach(me.vx, me.vz, tx, tz, f, dt, me.run);
  me.speed = Math.hypot(me.vx, me.vz);
  if (me.speed > 0.05) {
    me.idle = 0;
    let nx = me.x + me.vx * dt, nz = me.z + me.vz * dt;
    if (inWater(g.L, nx, nz)) { if (!inWater(g.L, nx, me.z)) nz = me.z; else if (!inWater(g.L, me.x, nz)) nx = me.x; else { nx = me.x; nz = me.z; } }
    const [rx, rz] = resolve(g.L, nx, nz);
    // ran into a wall, a tree or the water's edge: a thud, and the speed is gone
    const blocked = Math.hypot(rx - (me.x + me.vx * dt), rz - (me.z + me.vz * dt));
    if (blocked > 0.02 && me.speed > 2.6 && g.t - (me.bumpAt ?? -9) > 0.7) { me.bumpAt = g.t; me.vx *= 0.25; me.vz *= 0.25; sound(g, 'bump'); }
    // walking along a wall: only the speed along it is kept
    if (blocked > 1e-4 && dt > 0) { me.vx = (rx - me.x) / dt; me.vz = (rz - me.z) / dt; const sp = Math.hypot(me.vx, me.vz), cap = Math.max(top, 0.1); if (sp > cap) { me.vx *= cap / sp; me.vz *= cap / sp; } me.speed = Math.hypot(me.vx, me.vz); }
    [me.x, me.z] = [rx, rz];
    const gl = g.L?.ground;
    if (gl) {
      me.slopeX = (gl(me.x + 0.35, me.z) - gl(me.x - 0.35, me.z)) / 0.7;
      me.slopeZ = (gl(me.x, me.z + 0.35) - gl(me.x, me.z - 0.35)) / 0.7;
    }
    if (l > 0.05) return;
  }
  if (l > 0.05) return; // turning on the spot
  me.bank = 0; me.turnRate = 0;
  // a habit of their own when left alone
  me.idle += dt;
  if (me.idle > 7) { me.idle = -9; startAct(g, F.idle); if (Math.random() < 0.6) say(g, 'idle'); }
}

const STORM_LOSS = {
  flood: { bn: 'বন্যায় ডুবে গেল', en: 'Drowned by the flood' },
  hail: { bn: 'শিলায় ঝরে গেল', en: 'Stripped by the hail' },
  rain: { bn: 'বৃষ্টিতে ভিজে গজিয়ে গেল', en: 'Soaked and sprouted in the rain' },
  fog: { bn: 'কুয়াশা আর ঠান্ডায় পচে গেল', en: 'Rotted in the fog and cold' },
};
function kill(g, p, why) {
  p.dead = true; p.pests = 0; p.wasRipe = false; g.count.lost++;
  floater(g, why === 'storm' ? STORM_LOSS[g.R.storm.kind] : why === 'pests' ? { bn: `${gen(g.R.pestWord.bn)} কারণে নষ্ট`, en: `Lost to ${g.R.pestWord.en}` } : { bn: 'পানির অভাবে মরে গেল', en: 'Died of thirst' }, p.x, p.z, 'bad');
  sound(g, 'bad');
}

function stepPlots(g, dt) {
  const heat = g.ev.heat > 0, wet = g.ev.storm > 0 || g.ev.shower > 0;
  for (const p of g.plots) {
    if (!p.crop || p.dead) { p.moist = wet ? 1 : Math.max(0.2, p.moist - dt * 0.01); continue; }
    const c = g.R.crops[p.crop];
    const rate = 0.03 * c.thirst * (heat ? ((p.mulch || g.perks.cool) ? 1.4 : 2.6) * (g.F.heatHardy ? 0.75 : 1) : 1) * (g.perks.drip ? 0.7 : 1) * (1 - (p.fert || 0) * 0.3) * g.mods.dry;
    p.moist = wet ? 1 : Math.max(0, p.moist - rate * dt);
    if (p.moist > 0.12) {
      p.wilt = Math.max(0, p.wilt - dt * 2);
      if (!p.pests && p.g < 1) p.g = Math.min(1, p.g + (dt / (c.grow * (1 - p.fert * 0.5))) * (heat ? 0.8 : 1) * (p.feed ?? 1));
      if (!p.pests) p.health = Math.min(1, p.health + dt * 0.05);
      const lim = ripeAt(g);
      if (p.g >= lim && !p.wasRipe) {
        p.wasRipe = true;
        sound(g, 'chime');
        fx(g, 'harvest', p.x, p.z);
        floater(g, { bn: 'পেকেছে! ✨', en: 'Ripe! ✨' }, p.x, p.z, 'good');
      }
    } else {
      p.wilt += dt; p.health = Math.max(0, p.health - dt * 0.03);
      if (p.wilt > 16) { kill(g, p, 'dry'); continue; }
    }
    if (p.pests) {
      p.health -= dt * 0.045 * p.pests; p.pestT += dt;
      if (p.pestT > (g.perks.neem ? 22 : 13)) {
        p.pestT = 0;
        const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dc, dr]) => (p.c + dc >= 0 && p.c + dc < FCOLS && p.r + dr >= 0 && p.r + dr < FROWS ? g.plots[(p.r + dr) * FCOLS + p.c + dc] : null)).filter((q) => q && q.crop && !q.dead && !q.pests);
        if (n.length) n[Math.floor(Math.random() * n.length)].pests = 1;
      }
      if (p.health <= 0) kill(g, p, 'pests');
    }
  }
  if (g.ev.pestsLeft && !g.plots.some((p) => p.pests)) { g.ev.pestsLeft = false; g.ev.done.pests = true; emit(g, { type: 'alert', tone: 'ok', title: { bn: 'জমি আবার নিরাপদ', en: 'The field is safe again' }, body: { bn: 'ঠিক সময়ে ঠিক ব্যবস্থা।', en: 'The right step at the right time.' } }); }
}

// Walking into a named place of the village shows its name, and the farmer tells what it means to them. Dawn and dusk
// get a line of their own. Neither talks over a storm.
function stepPlaces(g) {
  const H = g.home, me = g.me;
  if (!H) return;
  const busy = !!g.ev.zone || g.ev.storm > 0;
  if (!busy) {
    if (!g.shedGreeted && g.S?.shed && Math.hypot(me.x - g.S.shed.x, me.z - g.S.shed.z) < 3.8) {
      g.shedGreeted = true;
      floater(g, { bn: 'রফিক ভাই: "আসসালামু আলাইকুম! খাঁটি বীজ ও সার মজুত আছে।"', en: 'Rafiq: "Greetings! Certified seeds & fertilizers ready."' }, g.S.shed.x, g.S.shed.z, 'ok');
    }
    if (!g.kioskGreeted && g.S?.kiosk && Math.hypot(me.x - g.S.kiosk.x, me.z - g.S.kiosk.z) < 3.8) {
      g.kioskGreeted = true;
      floater(g, { bn: 'কর্মকর্তা: "স্বাগতম! নাসা উপগ্রহ ও আবহাওয়া পরামর্শ নিন।"', en: 'Officer: "Welcome! Check NASA satellite & weather advisory."' }, g.S.kiosk.x, g.S.kiosk.z, 'ok');
    }
  }
  for (const p of H.places) {
    const [px, pz] = spot(g.S, p.at);
    if (g.seen.includes(p.id) || Math.hypot(me.x - px, me.z - pz) > p.r) continue;
    g.seen.push(p.id);
    emit(g, { type: 'place', place: p, n: g.seen.length, total: H.places.length });
    if (!busy) emit(g, { type: 'say', text: p.line, long: true });
  }
  const ph = dayPhase(g), was = g.phase; g.phase = ph;
  if (busy || g.won) return;
  if (ph < was && g.t > DAY * 0.5) emit(g, { type: 'say', text: H.dawn });
  else if (was < 0.71 && ph >= 0.71) emit(g, { type: 'say', text: H.dusk });
}

function stepEvents(g, dt) {
  const A = g.alerts, me = g.me;
  if (g.ev.heat > 0) { g.ev.heat -= dt; if (g.ev.heat <= 0) { g.ev.done.heat = true; emit(g, { type: 'alert', ...A.heatOff }); } }
  const z = g.ev.zone;
  if (z && z.left > 0) {
    z.left -= dt;
    if (z.left <= 0) {
      g.ev.storm = Math.round(16 * g.mods.storm); emit(g, { type: 'alert', ...A.stormOn }); sound(g, 'thunder');
      if (Math.hypot(me.x - z.x, me.z - z.z) > z.r) {
        me.down = 3.2; me.act = null; g.count.hurt++;
        const fine = Math.min(g.money, 60); g.money -= fine;
        say(g, 'hurt'); emit(g, { type: 'hurt', fine }); sound(g, 'bad');
      } else { emit(g, { type: 'safe' }); sound(g, 'good'); }
    }
  }
  if (g.ev.storm > 0) {
    g.ev.storm -= dt;
    if (g.R.storm.kind === 'flood') g.ev.flood = Math.min(1, g.ev.flood + dt / 5);
    if (Math.random() < dt * 0.4) { emit(g, { type: 'flash' }); sound(g, 'thunder'); }
    if (g.ev.storm <= 0) {
      // ripe crop left in the field is lost; a flood also takes what was nearly ripe
      const lim = g.R.storm.kind === 'flood' ? 0.8 : 1;
      let k = 0;
      for (const p of g.plots) if (p.crop && !p.dead && p.g >= lim && !(g.perks.drains && k++ % 2 === 0)) kill(g, p, 'storm');
      // bare soil, with no roots to hold it, loses its richest top layer to the rain or the flood
      const bare = g.plots.filter((p) => !p.crop || p.dead);
      let washed = 0;
      for (const p of bare) {
        if (!p.mulch) {
          p.fert = Math.max(0, p.fert - 0.15);
          washed++;
        }
      }
      g.count.eroded += washed;
      if (washed) emit(g, { type: 'toast', text: { bn: `ঝড়ে ${num(washed, 'bn')}টি খালি জমির ওপরের মাটি ধুয়ে গেল: কভার ক্রপ বা মালচ মাটি রক্ষা করে।`, en: `The storm washed topsoil off ${washed} bare plots: cover crops or mulch protect the soil.` } });
      g.ev.done.storm = true; g.ev.zone = null; emit(g, { type: 'alert', ...A.stormOff });
    }
  } else if (g.ev.flood > 0) g.ev.flood = Math.max(0, g.ev.flood - dt / 8);
  if (g.ev.glut > 0) { g.ev.glut -= dt; if (g.ev.glut <= 0) emit(g, { type: 'alert', ...A.glutOff }); }
}

// The day: 0 is sunrise; the sun sets at 0.75 and the short night runs to 1.
export const dayPhase = (g) => ((g.t / DAY) + 0.06) % 1;
export const dayOf = (g) => Math.floor(g.t / DAY + 0.06) + 1;
export const isNight = (g) => dayPhase(g) > 0.75;
export const clock = (g) => { const p = dayPhase(g), h = p < 0.75 ? 6 + (p / 0.75) * 12 : 18 + ((p - 0.75) / 0.25) * 12; return [Math.floor(h) % 24, Math.floor((h % 1) * 60)]; };

export function agriScorecard(g) {
  const c = g.count;
  const rotScore = Math.min(100, Math.max(0, Math.round(50 + (c.rotated * 8) + (c.legumes * 10) - (c.repeats * 10) - (c.eroded * 5))));
  const waterScore = Math.min(100, Math.max(0, Math.round(60 + (c.waterLayer * 12) + (c.satViews * 5) - (c.lost * 8))));
  const diversityScore = Math.min(100, Math.max(20, Math.round((c.rotated > 0 ? 50 : 20) + (c.legumes > 0 ? 30 : 0) + (c.harvested >= 6 ? 20 : 10))));
  const econScore = Math.min(100, Math.max(0, Math.round(Math.min(100, (c.earned / 1200) * 80) - (c.lost * 6))));

  const overall = Math.round((rotScore * 0.3) + (waterScore * 0.25) + (diversityScore * 0.25) + (econScore * 0.2));
  const stars = overall >= 80 ? 3 : overall >= 55 ? 2 : 1;

  const takeaways = [];
  if (c.repeats > 0) {
    takeaways.push({
      bn: 'একই জমিতে বারবার একই ফসল বোনা মাটির পুষ্টি নিঃশেষ করে ও ক্ষতিকর পোকা বাড়ায়। ফসল বদল করুন।',
      en: 'Repeating the same crop depletes specific soil nutrients and fosters pests. Prioritize rotation.',
      type: 'warning',
    });
  } else if (c.rotated > 0) {
    takeaways.push({
      bn: 'সুপরিকল্পিত ফসলচক্র! মাটির জীববৈচিত্র্য ও রোগ প্রতিরোধ ক্ষমতা সুরক্ষিত থেকেছে।',
      en: 'Superb crop rotation! Soil biome and natural pest resilience preserved.',
      type: 'good',
    });
  }
  if (c.legumes > 0) {
    takeaways.push({
      bn: 'ডালজাতীয় ফসল বায়ুমণ্ডলীয় নাইট্রোজেন শিকড়ে আবদ্ধ করে পরবর্তী ফসলের রাসায়নিক সারের খরচ কমায়।',
      en: 'Legumes fix atmospheric nitrogen, replenishing the root zone and reducing chemical fertilizer costs.',
      type: 'good',
    });
  }
  if (c.eroded > 0) {
    takeaways.push({
      bn: 'ঝড়ের সময় খালি জমিতে ক্ষয় ঘটে; কভার ক্রপ বা মালচ দিয়ে জমি ঢেকে রাখলে উর্বর উপরিমাটি টিকে থাকে।',
      en: 'Bare plots suffered topsoil erosion; organic mulch and cover crops retain critical humus.',
      type: 'warning',
    });
  }
  if (takeaways.length === 0) {
    takeaways.push({
      bn: 'নিয়মতান্ত্রিক সেচ ও আগাম বালাই দমন আপনার খামারকে টেকসই ও লাভজনক রাখবে।',
      en: 'Calculated irrigation and early IPM scouting ensure long-term agricultural resilience.',
      type: 'good',
    });
  }

  return {
    rotScore,
    waterScore,
    diversityScore,
    econScore,
    overall,
    stars,
    takeaways,
    level: g.level,
    xp: g.xp,
    soilHealth: g.soilHealth,
    carbonScore: g.carbonScore,
  };
}

export { rand };
