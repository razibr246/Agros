// Sell at the farm gate, or carry it to the market yourself? Answers "middlemen and lost profit" with the farmer's
// own numbers: the gate offer, the price they can get at the hat (their own, a neighbour's or the office's word),
// the truck fare from the cited rate (engine/truckBooking.js), the hat's fee and loading labour.
// It never invents a price. The district ticker (DAM) is retail and never stands in for the hat price.
import { estimateFare } from './truckBooking.js';

// offerKg: the middleman's farm-gate price (Tk/kg); hatKg: price at the market (Tk/kg); kg: how much;
// km: road distance to the market; shared: pool the truck with neighbours (pay for your share of the load);
// hatFeeKg: market fee or toll per kg; labourBdt: loading and unloading.
export function directSale({ offerKg, hatKg, kg, km, shared = false, hatFeeKg = 0, labourBdt = 0 }) {
  const o = Number(offerKg), h = Number(hatKg), w = Number(kg), d = Number(km);
  if (!(o > 0) || !(h > 0) || !(w > 0) || !(d > 0)) return null;
  const fare = estimateFare({ km: d, kg: w });
  const truck = shared ? fare.sharedFareBdt : fare.fareBdt;
  const gate = Math.round(o * w);
  const gross = Math.round(h * w);
  const costs = Math.round(truck + Math.max(0, Number(hatFeeKg) || 0) * w + Math.max(0, Number(labourBdt) || 0));
  const direct = gross - costs;
  const gain = direct - gate;
  // The middleman's spread: what the hat pays minus the gate offer, before and after the carrying costs.
  const spreadKg = Math.round((h - o) * 100) / 100;
  const keptShare = h > 0 ? Math.max(0, (h - o) / h) : 0;
  const breakEvenKg = Math.round(((costs / w) + o) * 100) / 100; // hat price above which carrying pays
  const verdict = gain > Math.max(200, gate * 0.03) ? 'carry' : gain < 0 ? 'gate' : 'close';
  return { gate, gross, truck, costs, direct, gain, spreadKg, keptShare, breakEvenKg, verdict, shared, fare, tags: ['OWN', 'RULE'] };
}

// Pooling: how the truck cost per kg falls when n neighbours share one truck for the same total load.
export function poolSaving({ kg, km, neighbours }) {
  const n = Math.max(1, Math.floor(Number(neighbours) || 1));
  const alone = estimateFare({ km, kg });
  const pooled = estimateFare({ km, kg: kg * n });
  return { aloneKg: alone.perKgBdt, pooledKg: pooled.perKgBdt, savedBdt: Math.max(0, Math.round((alone.perKgBdt - pooled.perKgBdt) * kg)) };
}
