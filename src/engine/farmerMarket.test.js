import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  tierPrice,
  buildLiveShareText,
  filterFarmerProfiles,
  summarizeDistrictStock,
  orderPipelineStep,
  generateFarmerChatReply,
} from './farmerMarket.js';

describe('farmerMarket engine', () => {
  it('computes standard, bulk, and wholesale tier pricing', () => {
    assert.deepEqual(tierPrice(40, 100, 5), { unitPriceTk: 40, discountPct: 0, tier: 'standard' });
    assert.deepEqual(tierPrice(40, 600, 5), { unitPriceTk: 38, discountPct: 5, tier: 'bulk' });
    assert.deepEqual(tierPrice(40, 2500, 5), { unitPriceTk: 37, discountPct: 8, tier: 'wholesale' });
  });

  it('builds bilingual live stock share text with phone and crop quantities', () => {
    const profile = {
      id: 'rahim',
      name: { bn: 'রহিম উদ্দিন', en: 'Rahim Uddin' },
      union: { bn: 'দেওপাড়া', en: 'Deopara' },
      upazila: { bn: 'গোদাগাড়ী', en: 'Godagari' },
      district: { bn: 'রাজশাহী', en: 'Rajshahi' },
      phone: '+8801712-445566',
      callAvailable: true,
      callHours: { bn: 'সকাল ৬টা – রাত ৯টা', en: '6 AM – 9 PM' },
    };
    const lots = [
      { crop: { bn: 'গম', en: 'Wheat' }, quantityKg: 1200, farmGatePriceTk: 42, grade: 'A' },
    ];
    const bn = buildLiveShareText(profile, lots, 'bn');
    assert.match(bn, /রহিম উদ্দিন/);
    assert.match(bn, /গম: 1200 কেজি/);
    assert.match(bn, /\+8801712-445566/);

    const en = buildLiveShareText(profile, lots, 'en');
    assert.match(en, /Rahim Uddin/);
    assert.match(en, /Wheat: 1200 kg/);
  });

  it('filters farmer profiles by district, upazila, crop, call availability, and query', () => {
    const profiles = [
      {
        id: 'p1',
        name: { en: 'Rahim Uddin', bn: 'রহিম উদ্দিন' },
        districtId: 'rajshahi',
        district: { en: 'Rajshahi', bn: 'রাজশাহী' },
        upazilaId: 'godagari',
        upazila: { en: 'Godagari', bn: 'গোদাগাড়ী' },
        union: { en: 'Deopara', bn: 'দেওপাড়া' },
        callAvailable: true,
        cropsGrown: [{ cropId: 'wheat', crop: { en: 'Wheat', bn: 'গম' }, areaDec: 80 }],
      },
      {
        id: 'p2',
        name: { en: 'Razib Miah', bn: 'রাজিব মিয়া' },
        districtId: 'dhaka',
        district: { en: 'Dhaka', bn: 'ঢাকা' },
        upazilaId: 'dhamrai',
        upazila: { en: 'Dhamrai', bn: 'ধামরাই' },
        union: { en: 'Chauhat', bn: 'চৌহাট' },
        callAvailable: false,
        cropsGrown: [{ cropId: 'maize', crop: { en: 'Maize', bn: 'ভুট্টা' }, areaDec: 110 }],
      },
    ];
    assert.equal(filterFarmerProfiles(profiles, { districtId: 'rajshahi' }).length, 1);
    assert.equal(filterFarmerProfiles(profiles, { cropId: 'maize' }).length, 1);
    assert.equal(filterFarmerProfiles(profiles, { callOnly: true }).length, 1);
    assert.equal(filterFarmerProfiles(profiles, { query: 'ভুট্টা' }).length, 1);
  });

  it('summarizes district stock and order pipeline steps', () => {
    const profiles = [
      { districtId: 'dhaka', district: { en: 'Dhaka', bn: 'ঢাকা' }, callAvailable: true, cropsGrown: [{ cropId: 'maize' }] },
    ];
    const lots = [{ districtId: 'dhaka', cropId: 'maize', quantityKg: 1600 }];
    const summary = summarizeDistrictStock(profiles, lots);
    assert.equal(summary[0].totalKg, 1600);
    assert.equal(summary[0].callReadyCount, 1);

    assert.equal(orderPipelineStep({ escrowStatus: 'released' }), 4);
    assert.equal(orderPipelineStep({ escrowStatus: 'held-bkash', deliveryTier: 'pooled-truck' }), 2);
    assert.equal(orderPipelineStep({ escrowStatus: 'held-bkash', pipelineStep: 3 }), 3);
  });

  it('generates context-aware farmer auto-replies for offers and questions', () => {
    const lot = {
      crop: { en: 'Hybrid Maize', bn: 'হাইব্রিড ভুট্টা' },
      upazila: { en: 'Dhamrai', bn: 'ধামরাই' },
      quantityKg: 1600,
      farmGatePriceTk: 31,
      grade: 'A',
      moisturePct: 13,
      pesticideSafe: true,
      bulkDiscountPct: 6,
    };
    const accepted = generateFarmerChatReply(lot, '', { offerPriceTk: 29, offerQtyKg: 600, lang: 'en' });
    assert.equal(accepted.acceptedPriceTk, 29);
    assert.equal(accepted.agreedQtyKg, 600);

    const counter = generateFarmerChatReply(lot, '', { offerPriceTk: 22, offerQtyKg: 500, lang: 'en' });
    assert.ok(counter.counterPriceTk > 22 && counter.counterPriceTk < 31);

    const moist = generateFarmerChatReply(lot, 'What is the moisture?', { lang: 'en' });
    assert.match(moist.text, /13%/);
  });
});
