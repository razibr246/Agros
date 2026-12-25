// Every field of the signed-in farmer as Chakra is told about it (engine/myFields.js): the same readings My field shows, taken
// from the copy on this device with nothing fetched. Loaded only when a question needs it: the saved satellite file is large.
import { readField } from '../../engine/fieldwatch';
import { fieldStory } from '../../engine/fieldStory';
import { boundaryOf, measure } from '../../engine/landgeom';
import { applyTest } from '../../engine/soiltest';
import { IRRIGATION, cropName } from '../../engine/crops';
import { UNIONS } from '../../data/demo';
import { savedAround } from '../../data/fieldWatch';
import { seriesNow } from '../fields/useFieldWatch';
import { lastLeafAnswer } from '../fields/FieldStory';
import { fieldSoil } from '../../store';

export function fieldBook({ myParcels, activeParcel, s, farmer, today }) {
  const main = activeParcel ?? myParcels[0];
  return myParcels.map((p) => {
    const series = seriesNow(p), reading = series.length ? readField({ series }, { today }) : null, b = boundaryOf(p);
    const active = p.id === activeParcel?.id, dec = b ? measure(b).area.decimal : p.area_dec, u = UNIONS.find((x) => x.id === p.union), est = fieldSoil[p.id], test = s.soilTests?.[p.id];
    const story = reading ? fieldStory({ reading, areaDec: dec, around: savedAround(p), doctor: p.id === main?.id ? lastLeafAnswer(s.requests, farmer.id) : null }) : null;
    return {
      id: p.id, name: p.name ?? { bn: p.villageBn ?? p.village, en: p.village }, village: { bn: p.villageBn ?? p.village, en: p.village }, union: u ? { bn: u.bn, en: u.en } : { bn: p.union, en: p.union },
      crop: story?.crop ? story.title : null, active, dec, irrigation: IRRIGATION[p.irrigation] ? { bn: IRRIGATION[p.irrigation].bn, en: IRRIGATION[p.irrigation].en } : null,
      story, ageDays: reading?.ageDays ?? null, soil: est || test ? applyTest(est ?? {}, test) : null, lastCrop: p.last_crop ? { bn: cropName(p.last_crop, 'bn'), en: cropName(p.last_crop, 'en') } : null,
      boundary: b ? (b.source === 'sample' ? 'sample outline (demo), not measured' : `drawn by ${b.source}`) : null,
      requests: s.requests.filter((r) => r.farmerId === farmer.id && (r.parcel ? r.parcel === p.id : active)).slice(0, 3),
    };
  });
}
