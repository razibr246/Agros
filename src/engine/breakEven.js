// Break-Even & Net Proceeds Calculator (pure, offline-first, bilingual).
// Inspired by KrishiBondhu AI's marketplace economics calculator, rebuilt cleanly for Agros.

export function computeBreakEven({
  qtyKg = 0,
  salePricePerKg = 0,
  cultivationCost = 0,
  transportCost = 0,
  sellingFees = 0,
  storageCost = 0,
  lossPct = 0,
} = {}) {
  const q = Math.max(0, Number(qtyKg) || 0);
  const price = Math.max(0, Number(salePricePerKg) || 0);
  const cult = Math.max(0, Number(cultivationCost) || 0);
  const trans = Math.max(0, Number(transportCost) || 0);
  const fees = Math.max(0, Number(sellingFees) || 0);
  const store = Math.max(0, Number(storageCost) || 0);
  const loss = Math.max(0, Math.min(80, Number(lossPct) || 0));

  const totalCost = Math.round(cult + trans + fees + store);
  const sellableKg = Math.round(q * (1 - loss / 100) * 10) / 10;
  const breakEvenPerKg = sellableKg > 0 ? Math.round((totalCost / sellableKg) * 100) / 100 : 0;
  const grossRevenue = Math.round(sellableKg * price);
  const netProceeds = Math.round(grossRevenue - totalCost);
  const marginPct = grossRevenue > 0 ? Math.round((netProceeds / grossRevenue) * 1000) / 10 : 0;

  return {
    qtyKg: q,
    sellableKg,
    lossKg: Math.round((q - sellableKg) * 10) / 10,
    totalCost,
    breakEvenPerKg,
    grossRevenue,
    netProceeds,
    marginPct,
    profitable: netProceeds >= 0,
  };
}
