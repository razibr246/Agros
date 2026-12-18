import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyWetSummary, evaluateDiseaseAlerts, PATHOGEN_LINKS } from './diseaseAlerts.js';

function makeHourly(daySpecs) {
  const time = [];
  const temperature_2m = [];
  const relative_humidity_2m = [];
  for (const { date, temp, wetHours, rhWet = 92, rhDry = 68, totalHours = 24 } of daySpecs) {
    for (let h = 0; h < totalHours; h += 1) {
      time.push(`${date}T${String(h).padStart(2, '0')}:00`);
      temperature_2m.push(temp);
      relative_humidity_2m.push(h < wetHours ? rhWet : rhDry);
    }
  }
  return { time, temperature_2m, relative_humidity_2m };
}

test('dailyWetSummary skips partial days with fewer than 20 hours', () => {
  const hourly = makeHourly([
    { date: '2026-12-18', temp: 16, wetHours: 8, totalHours: 24 },
    { date: '2026-12-19', temp: 15, wetHours: 8, totalHours: 10 },
  ]);
  const days = dailyWetSummary(hourly);
  assert.equal(days.length, 1);
  assert.equal(days[0].date, '2026-12-18');
  assert.equal(days[0].rh90Hours, 8);
});

test('evaluateDiseaseAlerts flags high potato late blight on 2 consecutive Hutton days in December', () => {
  const hourly = makeHourly([
    { date: '2026-12-18', temp: 15, wetHours: 7, rhWet: 92 },
    { date: '2026-12-19', temp: 16, wetHours: 8, rhWet: 94 },
    { date: '2026-12-20', temp: 19, wetHours: 2, rhWet: 90 },
  ]);
  const res = evaluateDiseaseAlerts(hourly, { todayIso: '2026-12-18' });
  const blight = res.alerts.find((a) => a.id === 'potato-late-blight');
  assert.equal(blight.level, 'high');
  assert.equal(blight.inSeason, true);
  assert.equal(blight.firstDay, '2026-12-18');
  assert.equal(blight.gbifUrl, PATHOGEN_LINKS['potato-late-blight'].gbifUrl);
  assert.equal(res.highest, 'high');
  assert.ok(blight.actions.length >= 2);
});

test('evaluateDiseaseAlerts suppresses late blight outside Nov-Feb season', () => {
  const hourly = makeHourly([
    { date: '2026-07-10', temp: 24, wetHours: 10, rhWet: 94 },
    { date: '2026-07-11', temp: 25, wetHours: 10, rhWet: 94 },
  ]);
  const res = evaluateDiseaseAlerts(hourly, { todayIso: '2026-07-10' });
  const blight = res.alerts.find((a) => a.id === 'potato-late-blight');
  assert.equal(blight.inSeason, false);
  assert.equal(blight.level, 'low');
});

test('evaluateDiseaseAlerts detects rice blast and early blight accurately', () => {
  const hourly = makeHourly([
    { date: '2026-11-05', temp: 23, wetHours: 9, rhWet: 86, rhDry: 60 },
    { date: '2026-11-06', temp: 24, wetHours: 9, rhWet: 86, rhDry: 60 },
  ]);
  const res = evaluateDiseaseAlerts(hourly, { todayIso: '2026-11-05' });
  const blast = res.alerts.find((a) => a.id === 'rice-blast');
  const early = res.alerts.find((a) => a.id === 'early-blight');
  assert.equal(blast.level, 'high');
  assert.equal(early.level, 'high');
  // Never embeds unverified chemical doses in action text
  for (const alert of res.alerts) {
    for (const act of alert.actions) {
      assert.doesNotMatch(act.en, /\b\d+\s*(g|ml)\s*(per|\/)\s*(l|litre|liter)/i);
    }
  }
});
