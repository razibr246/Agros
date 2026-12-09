// Pure engine helpers for District & Upazila Farmer Profiles, Live Stock Sharing,
// Volume-Tier Pricing, and Fulfillment Pipeline tracking.

export function tierPrice(basePriceTk, quantityKg, bulkDiscountPct = 5) {
  const base = Math.max(1, Number(basePriceTk) || 0);
  const qty = Math.max(0, Number(quantityKg) || 0);
  const disc = Math.max(0, Math.min(12, Number(bulkDiscountPct) || 0));
  if (qty >= 2000) {
    const pct = Math.min(15, Math.round(disc * 1.6));
    return { unitPriceTk: Math.max(1, Math.round(base * (1 - pct / 100))), discountPct: pct, tier: 'wholesale' };
  }
  if (qty >= 500) {
    return { unitPriceTk: Math.max(1, Math.round(base * (1 - disc / 100))), discountPct: disc, tier: 'bulk' };
  }
  return { unitPriceTk: base, discountPct: 0, tier: 'standard' };
}

export function buildLiveShareText(profile, lots = [], lang = 'bn') {
  if (!profile) return '';
  const activeLots = (lots || []).filter((l) => l.quantityKg > 0);
  if (lang === 'bn') {
    const lines = [
      `🌾 এগ্রোস লাইভ খামার মজুদ — ${profile.name.bn}`,
      `📍 ${profile.union.bn}, ${profile.upazila.bn}, ${profile.district.bn} জেলা`,
      profile.callAvailable ? `📞 সরাসরি কল করুন: ${profile.phone} (${profile.callHours.bn})` : `💬 অ্যাপ চ্যাটে যোগাযোগ করুন`,
      '',
      ...(activeLots.length
        ? activeLots.map(
            (l) =>
              `• ${l.crop.bn}: ${l.quantityKg} কেজি (${Math.round(l.quantityKg / 40)} মণ) · ৳${l.farmGatePriceTk}/কেজি (গ্রেড ${l.grade})`,
          )
        : ['• এই মুহূর্তে নতুন ফসল কাটার প্রস্তুতি চলছে।']),
    ];
    return lines.join('\n');
  }
  const lines = [
    `🌾 Agros Live Farm Stock — ${profile.name.en}`,
    `📍 ${profile.union.en}, ${profile.upazila.en}, ${profile.district.en} District`,
    profile.callAvailable ? `📞 Direct Call: ${profile.phone} (${profile.callHours.en})` : `💬 Message via Agros Direct Chat`,
    '',
    ...(activeLots.length
      ? activeLots.map(
          (l) =>
            `• ${l.crop.en}: ${l.quantityKg} kg (${Math.round(l.quantityKg / 40)} maund) · ৳${l.farmGatePriceTk}/kg (Grade ${l.grade})`,
        )
      : ['• Harvest preparation in progress.']),
  ];
  return lines.join('\n');
}

export function filterFarmerProfiles(
  profiles = [],
  { districtId = 'all', upazilaId = 'all', cropId = 'all', callOnly = false, query = '' } = {},
) {
  const q = String(query || '').trim().toLowerCase();
  return profiles.filter((p) => {
    if (districtId !== 'all' && p.districtId !== districtId) return false;
    if (upazilaId !== 'all' && p.upazilaId !== upazilaId) return false;
    if (callOnly && !p.callAvailable) return false;
    if (cropId !== 'all' && !(p.cropsGrown || []).some((c) => c.cropId === cropId)) return false;
    if (q) {
      const hay = [
        p.name?.en,
        p.name?.bn,
        p.district?.en,
        p.district?.bn,
        p.upazila?.en,
        p.upazila?.bn,
        p.union?.en,
        p.union?.bn,
        ...(p.cropsGrown || []).flatMap((c) => [c.crop?.en, c.crop?.bn, c.cropId]),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function summarizeDistrictStock(profiles = [], lots = []) {
  const byDistrict = new Map();
  for (const p of profiles) {
    const cur = byDistrict.get(p.districtId) || {
      districtId: p.districtId,
      district: p.district,
      farmerCount: 0,
      callReadyCount: 0,
      totalKg: 0,
      crops: new Set(),
    };
    cur.farmerCount += 1;
    if (p.callAvailable) cur.callReadyCount += 1;
    for (const c of p.cropsGrown || []) cur.crops.add(c.cropId);
    byDistrict.set(p.districtId, cur);
  }
  for (const l of lots) {
    if (l.quantityKg <= 0) continue;
    const dId = l.districtId || String(l.district?.en || '').toLowerCase();
    const cur = byDistrict.get(dId);
    if (cur) {
      cur.totalKg += l.quantityKg;
      cur.crops.add(l.cropId);
    }
  }
  return Array.from(byDistrict.values()).map((d) => ({
    ...d,
    crops: Array.from(d.crops),
  }));
}

export function orderPipelineStep(order) {
  if (!order) return 0;
  if (order.escrowStatus === 'released' || order.destinationQrScanned) return 4;
  if (typeof order.pipelineStep === 'number') return Math.max(0, Math.min(4, order.pipelineStep));
  if (order.deliveryTier === 'pooled-truck' || order.deliveryTier === 'bulk-exchange') return 2;
  if (order.originQrScanned) return 1;
  return 0;
}

export function generateFarmerChatReply(lot, buyerText = '', { offerPriceTk, offerQtyKg, lang = 'bn' } = {}) {
  if (!lot) return { text: '' };
  const basePrice = Math.max(1, Number(lot.farmGatePriceTk) || 30);
  const qty = Math.min(lot.quantityKg || 500, Math.max(50, Number(offerQtyKg) || 500));

  if (typeof offerPriceTk === 'number' && offerPriceTk > 0) {
    if (offerPriceTk >= Math.floor(basePrice * 0.92)) {
      return {
        text:
          lang === 'bn'
            ? `হ্যাঁ, ${qty} কেজির জন্য ৳${offerPriceTk}/কেজি দরে আমি রাজি! নিচের বাটনে ক্লিক করে এখনই অর্ডার ও এসক্রো লক করতে পারেন।`
            : `Deal! I accept ৳${offerPriceTk}/kg for ${qty} kg. Click below to lock the order in escrow right away.`,
        acceptedPriceTk: offerPriceTk,
        agreedQtyKg: qty,
      };
    }
    const counter = Math.max(offerPriceTk + 1, Math.round((basePrice + offerPriceTk) / 2));
    return {
      text:
        lang === 'bn'
          ? `৳${offerPriceTk}/কেজি একটু কম হয়ে যায়। ${qty} কেজির জন্য আমি ৳${counter}/কেজি রাখতে পারি — গ্রেড ${lot.grade} একদম পরিষ্কার ফসল।`
          : `৳${offerPriceTk}/kg is a bit low for Grade ${lot.grade}. I can do ৳${counter}/kg for ${qty} kg — clean, officer-verified stock.`,
      counterPriceTk: counter,
      agreedQtyKg: qty,
    };
  }

  const q = String(buyerText || '').toLowerCase();
  if (/আর্দ্রতা|moisture|গ্রেড|grade|মান|quality/.test(q)) {
    const moist = lot.moisturePct !== undefined ? `${lot.moisturePct}%` : (lang === 'bn' ? 'তাজা সংগ্রহ' : 'freshly harvested');
    return {
      text:
        lang === 'bn'
          ? `এটি গ্রেড ${lot.grade} ফসল, আর্দ্রতা ${moist} এবং ${lot.pesticideSafe ? 'নিরাপদ (PHI যাচাইকৃত)' : 'পরীক্ষিত'}।`
          : `This is Grade ${lot.grade} stock, moisture ${moist}, and ${lot.pesticideSafe ? 'pesticide-safe (PHI verified)' : 'checked'}.`,
    };
  }
  if (/বাল্ক|bulk|ছাড়|discount|৫০০|500|দাম|price/.test(q)) {
    const bulk = tierPrice(basePrice, 500, lot.bulkDiscountPct ?? 5);
    return {
      text:
        lang === 'bn'
          ? `৫০০+ কেজি নিলে ${bulk.discountPct}% ছাড়ে ৳${bulk.unitPriceTk}/কেজি পড়বে। এখনই ${lot.quantityKg} কেজি মজুদ আছে।`
          : `For 500+ kg, you get ${bulk.discountPct}% bulk discount at ৳${bulk.unitPriceTk}/kg. ${lot.quantityKg} kg is ready now.`,
    };
  }
  if (/পিকআপ|pickup|ট্রাক|truck|আজ|today|ডেলিভারি|delivery/.test(q)) {
    return {
      text:
        lang === 'bn'
          ? `হ্যাঁ, ${lot.upazila.bn} হাব থেকে আজই পিকআপ বা পুলড ট্রাকে তোলা যাবে। সরাসরি কল বা অর্ডার করুন।`
          : `Yes, ready for pickup or pooled truck loading from ${lot.upazila.en} hub today. You can call or lock escrow.`,
    };
  }
  return {
    text:
      lang === 'bn'
        ? `ধন্যবাদ! আমার কাছে ${lot.quantityKg} কেজি ${lot.crop.bn} (৳${basePrice}/কেজি) প্রস্তুত আছে। আরও কিছু জানার থাকলে বলুন বা কল করুন।`
        : `Thank you! I have ${lot.quantityKg} kg of ${lot.crop.en} ready at ৳${basePrice}/kg. Let me know or tap Call anytime.`,
  };
}
