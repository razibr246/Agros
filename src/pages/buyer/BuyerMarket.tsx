import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ShoppingBag, ShieldCheck, Clock, MessageSquare, QrCode,
  CheckCircle2, Lock, X, Send, Filter, Phone, PhoneCall,
  Share2, MapPin, Star, Warehouse, Bell, BellRing, Plus,
  Copy, Sprout, Search, Sparkles, Truck, UserCheck, Briefcase,
} from 'lucide-react';
import { useStore } from '../../store';
import { usePostHarvest } from '../../context/PostHarvestContext';
import { num } from '../../engine/dates';
import { getDivisions, getDistricts, getUpazilas, getUpazilaInfo, buildUpazilaFarmerProfile } from '../../engine/bdGeo';
import { q10ShelfLife, spotVsStorageCircuitBreaker, rankBuyerHubBids, underwriteWarehouseCredit } from '../../engine/coldChain';
import { dispatchZapierEvent, readZapierLog } from '../../engine/zapierBridge';
import TradeInvoiceCard from '../../components/shared/TradeInvoiceCard';
import OrderTrackerCard from '../../components/shared/OrderTrackerCard';
import { dispatchN8nEvent } from '../../engine/n8nBridge';
import { cropImageFor, farmerPortraitFor } from '../../data/cropMedia';
import CropPicture from '../../components/CropPicture';
import {
  tierPrice,
  buildLiveShareText,
  filterFarmerProfiles,
  summarizeDistrictStock,
  orderPipelineStep,
  generateFarmerChatReply,
} from '../../engine/farmerMarket';
import { Card, Badge, Button } from '../../components/ui';
import RealAccountCard from '../../components/accounts/RealAccountCard';
import BookTruck from '../../components/truck/BookTruck';
import { HatBazarShedArt } from '../../components/art/AgrosArt';
import type {
  CustomerOrder,
  DeliveryTier,
  FarmerMarketProfile,
  HarvestLot,
} from '../../types/postHarvest';

const CROP_CATALOG = [
  { id: 'maize', bn: 'ভুট্টা (হাইব্রিড)', en: 'Hybrid Maize', defaultPrice: 31, shelfHours: 1800, moisture: 13 },
  { id: 'wheat', bn: 'গম (বারি গম-৩৩)', en: 'Wheat (BARI Gom-33)', defaultPrice: 42, shelfHours: 2160, moisture: 12 },
  { id: 'tomato', bn: 'শীতের টমেটো', en: 'Winter Tomato', defaultPrice: 38, shelfHours: 48, moisture: undefined },
  { id: 'potato', bn: 'ডায়মন্ড আলু', en: 'Diamant Potato', defaultPrice: 24, shelfHours: 720, moisture: undefined },
  { id: 'boro', bn: 'ব্রি ধান৬৭', en: 'BRRI Dhan67', defaultPrice: 34, shelfHours: 2160, moisture: 12.5 },
  { id: 'mustard', bn: 'বারি সরিষা-১৪', en: 'BARI Mustard-14', defaultPrice: 82, shelfHours: 1440, moisture: 9 },
  { id: 'lentil', bn: 'বারি মসুর-৮', en: 'BARI Masur-8', defaultPrice: 92, shelfHours: 1440, moisture: 11 },
];

const PIPELINE_STEPS = [
  { bn: 'সংগ্রহ', en: 'Harvested' },
  { bn: 'প্যাকিং', en: 'Packed' },
  { bn: 'পুলড ট্রাক', en: 'Pooled Truck' },
  { bn: 'পথে', en: 'In Transit' },
  { bn: 'ডেলিভারি ও এসক্রো মুক্ত', en: 'Delivered' },
];

function QrPassportModal({ order, lot, onClose, T }: { order: CustomerOrder; lot?: HarvestLot; onClose: () => void; T: any }) {
  const [svg, setSvg] = useState('');
  const payload = JSON.stringify({
    orderId: order.id,
    lotId: order.lotId,
    farmer: lot?.farmerName.en || 'Agros Farmer',
    upazila: lot?.upazila.en || 'Godagari',
    grade: lot?.grade || 'A',
    pesticideSafe: lot?.pesticideSafe ?? true,
    sha256: lot?.provenanceHash || '',
  });

  useEffect(() => {
    QRCode.toString(payload, { type: 'svg', margin: 1, width: 164, color: { dark: '#0f291c', light: '#ffffff' } })
      .then(setSvg)
      .catch(() => setSvg(''));
  }, [payload]);

  return (
    <div className="fixed inset-0 z-[1900] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={T('খামার-থেকে-টেবিল QR পাসপোর্ট', 'Farm-to-Table QR Passport')}>
      <div className="absolute inset-0 bg-primary-950/60 backdrop-blur-xs" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-3xl border border-border bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-primary-950">
            <QrCode size={19} className="text-primary-700" />
            {T('খামার-থেকে-টেবিল QR পাসপোর্ট', 'Farm-to-Table QR Passport')}
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full bg-black/5 hover:bg-black/10 cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <div className="flex justify-center rounded-2xl border border-border bg-canvas p-4">
          {svg ? <div className="h-[164px] w-[164px]" dangerouslySetInnerHTML={{ __html: svg }} /> : <div>QR…</div>}
        </div>

        <dl className="grid grid-cols-2 gap-2 text-[12.5px] rounded-2xl bg-canvas p-3.5">
          <div><dt className="text-muted">{T('অর্ডার আইডি', 'Order ID')}</dt><dd className="font-mono font-bold">{order.id}</dd></div>
          <div><dt className="text-muted">{T('ওটিপি কোড', 'OTP Code')}</dt><dd className="font-mono font-bold text-primary-800">{order.otpCode}</dd></div>
          <div><dt className="text-muted">{T('কৃষক', 'Farmer')}</dt><dd className="font-bold">{lot ? lot.farmerName.en : '—'}</dd></div>
          <div><dt className="text-muted">{T('উপজেলা', 'Upazila')}</dt><dd className="font-bold">{lot ? lot.upazila.en : '—'}</dd></div>
          <div><dt className="text-muted">{T('ফসল ও গ্রেড', 'Crop & Grade')}</dt><dd className="font-bold">{lot ? `${lot.crop.en} (Grade ${lot.grade})` : '—'}</dd></div>
          <div><dt className="text-muted">{T('কীটনাশক নিরাপত্তা', 'Pesticide-Safe')}</dt><dd className="font-bold text-emerald-700">{lot?.pesticideSafe ? T('যাচাইকৃত নিরাপদ', 'Verified Safe') : '—'}</dd></div>
        </dl>

        <div className="rounded-xl bg-primary-50/70 p-2.5 font-mono text-[10.5px] text-primary-950 break-all">
          <span className="font-bold">SHA-256 Seal:</span> {lot?.provenanceHash || order.id}
        </div>
      </div>
    </div>
  );
}

export default function BuyerMarket({ embedded = false, initialTab = 'lots' }: { embedded?: boolean; initialTab?: 'lots' | 'orders' | 'profiles' | 'buyerProfile' | 'truck' } = {}) {
  const { s, T, L, toast } = useStore();
  const {
    lots,
    orders,
    activeBuyer,
    buyers,
    farmerProfiles = [],
    watchAlerts = [],
    callLogs = [],
    backendMode = 'demo',
    offlineQueueCount = 0,
    syncOfflineQueue,
    selectBuyer,
    placeOrder,
    confirmOrderDelivery,
    advanceOrderPipeline,
    submitOrderFeedback,
    sendLotMessage,
    listHarvestFromFarmer,
    toggleFarmerCallAvailability,
    updateFarmerLiveNote,
    toggleCropWatch,
    logFarmerCall,
  } = usePostHarvest();
  const lang = s.lang;

  const [activeTab, setActiveTab] = useState<'lots' | 'orders' | 'profiles' | 'buyerProfile' | 'truck'>(initialTab);
  useEffect(() => { setActiveTab(initialTab); }, [initialTab]);
  const [bdDivision, setBdDivision] = useState('');
  const [bdDistrict, setBdDistrict] = useState('');
  const [bdUpazila, setBdUpazila] = useState('');
  const [buyerCustom, setBuyerCustom] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('agros_buyer_custom_profile') || 'null') || {
        name: 'Nadia Rahman · Dhaka Fresh Basket',
        phone: '+8801711-004422',
        division: 'Dhaka',
        district: 'Dhaka',
        upazila: 'Dhamrai',
        businessType: 'Direct Urban Retail & Restaurant Supply',
      };
    } catch {
      return { name: 'Nadia Rahman', phone: '+8801711-004422', division: 'Dhaka', district: 'Dhaka', upazila: 'Dhamrai', businessType: 'Direct Buyer' };
    }
  });
  const [buyerGigs, setBuyerGigs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('agros_buyer_gigs') || 'null');
      if (Array.isArray(saved) && saved.length) return saved;
    } catch { /* fallback */ }
    return [
      { id: 'GIG-101', crop: 'Winter Tomato', qtyKg: 500, targetTk: 38, division: 'Rajshahi', district: 'Rajshahi', upazila: 'Godagari', tier: 'pooled-truck', note: 'Weekly crate pickup · Direct farmer payment via bKash escrow' },
      { id: 'GIG-102', crop: 'Diamant Potato', qtyKg: 1500, targetTk: 24, division: 'Rangpur', district: 'Rangpur', upazila: 'Mithapukur', tier: 'bulk-exchange', note: 'Cold-storage graded Lot · Partner fleet or direct pickup' },
    ];
  });
  const [gigDraft, setGigDraft] = useState({ crop: 'Winter Tomato', qtyKg: 300, targetTk: 36, tier: 'local-hub', note: '' });
  const [dispatchedDrivers, setDispatchedDrivers] = useState<Record<string, { tier: DeliveryTier; driver: string; vehicle: string; plate: string; phone: string; etaMin: number; stage: 'assigned' | 'picked' | 'arrived' }>>({});
  const [preBooks, setPreBooks] = useState<Record<string, { crop: string; qtyKg: number; at: string }>>(() => {
    try { return JSON.parse(localStorage.getItem('agros_farmer_prebooks') || '{}'); } catch { return {}; }
  });
  const savePreBook = (farmerId: string, farmerName: string, crop: string, qtyKg = 250) => {
    const next = { ...preBooks, [farmerId]: { crop, qtyKg, at: new Date().toLocaleDateString() } };
    setPreBooks(next);
    try { localStorage.setItem('agros_farmer_prebooks', JSON.stringify(next)); } catch { /* noop */ }
    toast(`${farmerName}-এর পরবর্তী ফসল (${crop}) বুক করা হয়েছে`, `Pre-booked next harvest (${crop}) with ${farmerName}`);
  };

  const bdDivisions = useMemo(() => getDivisions(), []);
  const bdDistricts = useMemo(() => getDistricts(bdDivision), [bdDivision]);
  const bdUpazilas = useMemo(() => getUpazilas(bdDistrict, bdDivision), [bdDistrict, bdDivision]);

  const dispatchTransportDriver = (orderId: string, orderTier: DeliveryTier) => {
    const fleet = {
      'local-hub': { driver: 'রহমত আলী (Rahmat Ali)', vehicle: 'ইলেকট্রিক ভ্যান (Local Van)', plate: 'ভ্যান-ঢাকা-১৪২', phone: '+8801712-449910', etaMin: 11 },
      'pooled-truck': { driver: 'কামাল হোসেন (Kamal Hossain)', vehicle: '১.৫ টন পিকআপ (Upazila Hub)', plate: 'ঢাকা মেট্রো-ন-১১-৪৮২১', phone: '+8801815-772209', etaMin: 24 },
      'bulk-exchange': { driver: 'সেলিম মিয়া (Agros Partner Fleet)', vehicle: '৫ টন ট্রাক (District Partner)', plate: 'ঢাকা মেট্রো-ট-১৪-৯৯০৩', phone: '+8801911-665533', etaMin: 38 },
    };
    const picked = fleet[orderTier] || fleet['local-hub'];
    setDispatchedDrivers((prev) => ({ ...prev, [orderId]: { tier: orderTier, ...picked, stage: 'assigned' } }));
    toast(`গাড়িওয়ালা ${picked.driver} আসছেন (${picked.etaMin} মিনিট)`, `Driver ${picked.driver} dispatched (${picked.etaMin} min ETA)`);
  };
  const [districtFilter, setDistrictFilter] = useState('all');
  const [upazilaFilter, setUpazilaFilter] = useState('all');
  const [cropFilter, setCropFilter] = useState('all');
  const [freshOnly, setFreshOnly] = useState(false);
  const [callOnly, setCallOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState(120);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedLot, setSelectedLot] = useState<HarvestLot | null>(null);
  const [orderQty, setOrderQty] = useState(50);
  const [negotiatedPriceTk, setNegotiatedPriceTk] = useState<number | null>(null);
  const [tier, setTier] = useState<DeliveryTier>('pooled-truck');
  const [escrowMethod, setEscrowMethod] = useState<'held-bkash' | 'held-nagad'>('held-bkash');
  const [paymentChannel, setPaymentChannel] = useState('bKash Wallet');
  const [orderDisputes, setOrderDisputes] = useState<Record<string, { reason: string; status: 'OPEN' | 'RELEASE_TO_FARMER' | 'REFUND_TO_BUYER' }>>({});
  const [driverTelemetry, setDriverTelemetry] = useState<Record<string, { tempC: number; rhPct: number; shareGps: boolean }>>({});
  const hubBids = useMemo(() => rankBuyerHubBids({ cropId: cropFilter === 'all' ? 'tomato' : cropFilter, quantityKg: 1000, grade: 'A', basePriceTk: 38 }), [cropFilter]);
  const circuitCheck = useMemo(() => spotVsStorageCircuitBreaker({ quantityKg: 1000, costFloorTk: 18, spotOfferTk: 14, pooledNetTk: hubBids[0]?.netTkPerKg ?? 38 }), [hubBids]);
  const creditProfile = useMemo(() => underwriteWarehouseCredit({ grade: 'A', collateralValueTk: 28000, verifiedIdentity: true }), []);

  const [chatLot, setChatLot] = useState<HarvestLot | null>(null);
  const [chatText, setChatText] = useState('');
  const [farmerTyping, setFarmerTyping] = useState(false);
  const [offerPrice, setOfferPrice] = useState<string>('');
  const [offerQty, setOfferQty] = useState<string>('500');

  const [activeProfile, setActiveProfile] = useState<FarmerMarketProfile | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [callProfile, setCallProfile] = useState<FarmerMarketProfile | null>(null);
  const [callState, setCallState] = useState<'idle' | 'connected'>('idle');
  const [callSeconds, setCallSeconds] = useState(0);
  const [callMuted, setCallMuted] = useState(false);

  const [showShareModal, setShowShareModal] = useState(false);
  const [watchBanner, setWatchBanner] = useState<string | null>(null);
  const [reviewDrafts, setReviewDrafts] = useState<Record<string, { rating: number; comment: string }>>({});

  const [shareFarmerId, setShareFarmerId] = useState(farmerProfiles[0]?.id || 'rahim');
  const [shareCropId, setShareCropId] = useState('maize');
  const [shareQty, setShareQty] = useState(800);
  const [sharePrice, setSharePrice] = useState(31);
  const [shareStorage, setShareStorage] = useState<'farm-gate' | 'union-hub' | 'cold-storage'>('union-hub');

  const [passportOrder, setPassportOrder] = useState<CustomerOrder | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});

  const profileByFarmerId = useMemo(() => {
    const map = new Map<string, FarmerMarketProfile>();
    for (const p of farmerProfiles) map.set(p.id, p);
    return map;
  }, [farmerProfiles]);

  const districtSummaries = useMemo(
    () => summarizeDistrictStock(farmerProfiles, lots),
    [farmerProfiles, lots],
  );

  const crops = useMemo(() => [...new Set(lots.map((l: HarvestLot) => l.cropId))], [lots]);
  const upazilas = useMemo(() => {
    const list = lots.filter((l: HarvestLot) =>
      districtFilter === 'all' ? true : (l.districtId || l.district.en.toLowerCase()) === districtFilter,
    );
    return [...new Set(list.map((l: HarvestLot) => l.upazilaId))];
  }, [lots, districtFilter]);

  const filteredLots = useMemo(
    () =>
      lots.filter((l: HarvestLot) => {
        if (l.quantityKg <= 0) return false;
        const dId = l.districtId || l.district.en.toLowerCase();
        if (bdDivision && !bdDistrict && !bdDistricts.some((d) => d.en.toLowerCase() === dId)) return false;
        if (bdDistrict && dId !== bdDistrict.toLowerCase()) return false;
        if (bdUpazila && l.upazila.en.toLowerCase() !== bdUpazila.toLowerCase()) return false;
        if (districtFilter !== 'all' && dId !== districtFilter) return false;
        if (cropFilter !== 'all' && l.cropId !== cropFilter) return false;
        if (upazilaFilter !== 'all' && l.upazilaId !== upazilaFilter) return false;
        if (freshOnly && l.shelfLifeHours > 72) return false;
        if (l.farmGatePriceTk > maxPrice) return false;
        if (callOnly) {
          const prof = profileByFarmerId.get(l.farmerId);
          if (!prof?.callAvailable) return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          const hay = `${l.crop.en} ${l.crop.bn} ${l.farmerName.en} ${l.farmerName.bn} ${l.upazila.en} ${l.district.en}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      }),
    [lots, bdDivision, bdDistrict, bdDistricts, bdUpazila, districtFilter, cropFilter, upazilaFilter, freshOnly, maxPrice, callOnly, searchQuery, profileByFarmerId],
  );

  const selectedUpazilaInfo = useMemo(() => (bdUpazila ? getUpazilaInfo(bdUpazila) : null), [bdUpazila]);

  const filteredProfiles = useMemo(() => {
    const base = filterFarmerProfiles(farmerProfiles, {
      districtId: districtFilter,
      upazilaId: upazilaFilter,
      cropId: cropFilter,
      callOnly,
      query: searchQuery,
    });
    if (bdUpazila) {
      const hasMatch = base.some((p: any) => p.upazila?.en?.toLowerCase() === bdUpazila.toLowerCase());
      if (!hasMatch) {
        const gen = buildUpazilaFarmerProfile(bdUpazila, farmerProfiles);
        return gen ? [gen, ...base] : base;
      }
      return base.map((p: any) => buildUpazilaFarmerProfile(p.upazila?.en || p.upazilaId, [p]) || p);
    }
    if (bdDistrict && base.length < 3) {
      const extra = bdUpazilas
        .slice(0, 4)
        .map((u) => buildUpazilaFarmerProfile(u.id, farmerProfiles))
        .filter((g): g is NonNullable<typeof g> => Boolean(g) && !base.some((b: any) => b.id === g.id));
      return [...base, ...extra];
    }
    return base.map((p: any) => buildUpazilaFarmerProfile(p.upazila?.en || p.upazilaId, [p]) || p);
  }, [farmerProfiles, districtFilter, upazilaFilter, cropFilter, callOnly, searchQuery, bdUpazila, bdDistrict, bdUpazilas]);

  const tierCostPerKg = (t: DeliveryTier) => (t === 'local-hub' ? 2.5 : t === 'pooled-truck' ? 4.5 : 3.2);
  const baseUnitPrice = negotiatedPriceTk ?? (selectedLot?.farmGatePriceTk || 0);
  const activePricing = selectedLot
    ? negotiatedPriceTk
      ? { unitPriceTk: negotiatedPriceTk, discountPct: 0, tier: 'negotiated' }
      : tierPrice(selectedLot.farmGatePriceTk, orderQty, selectedLot.bulkDiscountPct ?? 5)
    : { unitPriceTk: 0, discountPct: 0, tier: 'standard' };
  const deliveryCostTk = selectedLot ? Math.round(orderQty * tierCostPerKg(tier)) : 0;
  const goodsTk = selectedLot ? Math.round(orderQty * (activePricing.unitPriceTk || baseUnitPrice)) : 0;
  const totalTk = goodsTk + deliveryCostTk;
  const farmerSharePct = totalTk > 0 ? Math.round((goodsTk / totalTk) * 100) : 82;

  useEffect(() => {
    if (callState !== 'connected') return;
    const id = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [callState]);

  const sendWithAutoReply = (
    lot: HarvestLot,
    text: string,
    opts?: { offerPriceTk?: number; offerQtyKg?: number },
  ) => {
    sendLotMessage(lot.id, L(activeBuyer.name), text, {
      senderRole: 'buyer',
      ...(opts?.offerPriceTk ? { offerPriceTk: opts.offerPriceTk } : {}),
      ...(opts?.offerQtyKg ? { offerQtyKg: opts.offerQtyKg } : {}),
    });
    setFarmerTyping(true);
    setTimeout(() => {
      const reply = generateFarmerChatReply(lot, text, { ...opts, lang });
      sendLotMessage(lot.id, L(lot.farmerName), reply.text, {
        senderRole: 'farmer',
        ...(reply.acceptedPriceTk ? { acceptedPriceTk: reply.acceptedPriceTk } : {}),
        ...(reply.counterPriceTk ? { counterPriceTk: reply.counterPriceTk } : {}),
        ...(reply.agreedQtyKg ? { agreedQtyKg: reply.agreedQtyKg } : {}),
      });
      setFarmerTyping(false);
    }, 650);
  };

  const submitCheckout = () => {
    if (!selectedLot) return;
    const ord = placeOrder({
      lotId: selectedLot.id,
      quantityKg: orderQty,
      deliveryTier: tier,
      deliveryCostTk,
      escrowMethod,
      ...(negotiatedPriceTk ? { overrideUnitPriceTk: negotiatedPriceTk } : {}),
    });
    if (ord) {
      toast(
        `${ord.id} এসক্রোতে (${escrowMethod === 'held-bkash' ? 'bKash' : 'Nagad'}) লক হয়েছে`,
        `Order ${ord.id} locked in ${escrowMethod === 'held-bkash' ? 'bKash' : 'Nagad'} escrow`,
      );
      setSelectedLot(null);
      setNegotiatedPriceTk(null);
      setPassportOrder(ord);
    }
  };

  const shareProfileLiveStock = async (profile: FarmerMarketProfile) => {
    const farmerLots = lots.filter((l: HarvestLot) => l.farmerId === profile.id && l.quantityKg > 0);
    const text = buildLiveShareText(profile, farmerLots, lang);
    try {
      if (navigator.share) {
        await navigator.share({ title: L(profile.name), text });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      }
      toast('লাইভ মজুদের তথ্য কপি/শেয়ার হয়েছে', 'Live farm stock summary copied & ready to share');
    } catch {
      toast('লাইভ মজুদের তথ্য প্রস্তুত হয়েছে', 'Live stock summary prepared');
    }
  };

  const handlePublishLiveStock = async (e: any) => {
    e.preventDefault();
    const prof = profileByFarmerId.get(shareFarmerId) || farmerProfiles[0];
    const cropMeta = CROP_CATALOG.find((c) => c.id === shareCropId) || CROP_CATALOG[0];
    if (!prof) return;
    const created = await listHarvestFromFarmer({
      farmerId: prof.id,
      farmerName: prof.name,
      upazila: prof.upazila,
      upazilaId: prof.upazilaId,
      district: prof.district,
      districtId: prof.districtId,
      crop: { bn: cropMeta.bn, en: cropMeta.en },
      cropId: cropMeta.id,
      quantityKg: Math.max(50, Number(shareQty) || 100),
      grade: 'A',
      harvestDate: new Date().toISOString().slice(0, 10),
      shelfLifeHours: cropMeta.shelfHours,
      farmGatePriceTk: Math.max(10, Number(sharePrice) || cropMeta.defaultPrice),
      traditionalRetailPriceTk: Math.round((Number(sharePrice) || cropMeta.defaultPrice) * 1.65),
      pesticideSafe: true,
      verifiedByOfficer: prof.verifiedOfficer,
      storageType: shareStorage,
      storageTempC: shareStorage === 'cold-storage' ? 4 : undefined,
      moisturePct: cropMeta.moisture,
      harvestStatus: 'harvesting-now',
      bulkDiscountPct: 5,
    });
    setShowShareModal(false);
    setActiveTab('lots');
    const matchedWatch = watchAlerts.find(
      (w: any) => w.cropId === cropMeta.id && w.districtId === prof.districtId,
    );
    if (matchedWatch) {
      setWatchBanner(
        T(
          `ওয়াচলিস্ট অ্যালার্ট: ${prof.district.bn} জেলায় নতুন ${cropMeta.bn} (${created.quantityKg} কেজি, ৳${created.farmGatePriceTk}/কেজি) লাইভ হয়েছে!`,
          `Watchlist Alert: New ${cropMeta.en} (${created.quantityKg} kg at ৳${created.farmGatePriceTk}/kg) just went live in ${prof.district.en}!`,
        ),
      );
    }
    toast(`${created.id} লাইভ বাজারে প্রকাশিত হয়েছে`, `${created.id} published live to Buyer Market`);
  };

  const openFarmerChat = (farmerId: string) => {
    const lot = lots.find((l: HarvestLot) => l.farmerId === farmerId && l.quantityKg > 0) || lots[0];
    if (lot) {
      setChatLot(lot);
      setOfferPrice(String(Math.max(10, lot.farmGatePriceTk - 2)));
    }
  };

  const quickReplies = [
    { bn: 'আর্দ্রতা ও গ্রেড কেমন?', en: 'What is the moisture & grade?' },
    { bn: '৫০০+ কেজিতে বাল্ক দাম কত?', en: 'Bulk price for 500+ kg?' },
    { bn: 'আজ পিকআপ বা ট্রাক পুল করা যাবে?', en: 'Available for pickup/pooled truck today?' },
  ];

  const liveChatLot = chatLot ? lots.find((l: HarvestLot) => l.id === chatLot.id) || chatLot : null;
  const chatFarmerProfile = liveChatLot ? profileByFarmerId.get(liveChatLot.farmerId) : undefined;

  return (
    <div className={embedded ? 'space-y-8' : 'page-shell pb-24 pt-[98px] sm:pt-[116px] space-y-8'}>
      {/* Header + Buyer Switcher */}
      {!embedded && (
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="glass-pill font-mono-label inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-primary-800">
              <ShoppingBag size={14} className="text-primary-600" />
              {T('সরাসরি ক্রেতা বাজার · জেলা ও উপজেলা নেটওয়ার্ক', 'DIRECT BUYER MARKET · DISTRICT & UPAZILA NETWORK')}
            </span>
            <Badge tone={backendMode === 'live' ? 'green' : 'slate'}>
              {backendMode === 'live' ? T('লাইভ ডাটাবেস', 'LIVE DB') : T('ডেমো মোড', 'DEMO')}
            </Badge>
            {offlineQueueCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  const res = await syncOfflineQueue?.();
                  toast(`${res?.flushed || 0}টি অফলাইন কাজ সিঙ্ক হয়েছে`, `Synced ${res?.flushed || 0} queued action(s)`);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-950 cursor-pointer"
              >
                {T(`সিঙ্ক বাকি (${num(offlineQueueCount, 'bn')})`, `Sync Queued (${offlineQueueCount})`)}
              </button>
            )}
          </div>
          <h1 className="mt-3 text-[28px] font-bold leading-tight sm:text-[38px] text-ink">
            {T('কৃষকের যাচাইকৃত ফসল ', 'Verified Farm-Gate Lots — ')}
            <span className="em-accent ag-em-grad">{T('ফড়িয়াবিহীন সরাসরি', 'Zero Middlemen')}</span>
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-muted">
            {T(
              'জেলা ও উপজেলা ভিত্তিক ফার্ম প্রোফাইল, লাইভ ফসল মজুদ শেয়ার (ভুট্টা, গম, টমেটো, আলু), সরাসরি চ্যাট, ফোন কল ও bKash/Nagad এসক্রো।',
              'District & upazila farm profiles, live crop stock sharing (maize, wheat, tomato, potato), direct chat, instant phone call & bKash/Nagad escrow.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-stretch gap-3">
          <HatBazarShedArt className="hidden h-24 w-48 shrink-0 lg:block" />
          <Card className="p-3.5 bg-white min-w-[260px]">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted">{T('সক্রিয় ক্রেতা', 'Active Buyer')}</div>
            <select
              value={activeBuyer.id}
              onChange={(e) => selectBuyer(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-border bg-canvas px-2.5 text-[13px] font-bold leading-tight text-ink outline-none"
            >
              {buyers.map((b: any) => (
                <option key={b.id} value={b.id}>{L(b.name)}</option>
              ))}
            </select>
            <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-muted">
              <span>{L(activeBuyer.city)}</span>
              <Link to="/login" className="font-semibold text-primary-700 hover:underline">{T('ভূমিকা বদলান', 'Switch role')}</Link>
            </div>
          </Card>
        </div>
      </div>
      )}

      {!embedded && <RealAccountCard role="buyer" />}

      {/* Mode Tabs + Live Stock Share CTA */}
      {watchBanner && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-[13.5px] font-bold text-amber-950">
          <span className="flex items-center gap-2"><BellRing size={16} className="text-amber-700" /> {watchBanner}</span>
          <button type="button" onClick={() => setWatchBanner(null)} className="grid h-7 w-7 place-items-center rounded-full hover:bg-amber-200/60 cursor-pointer"><X size={14} /></button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-2xl border border-border bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab('lots')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13.5px] font-bold transition cursor-pointer ${
              activeTab === 'lots' ? 'bg-primary-700 text-white shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            <ShoppingBag size={15} />
            {T('লাইভ ফসলের লট', 'Live Crop Lots')}
            <span className={`rounded-full px-2 py-0.5 text-[11px] ${activeTab === 'lots' ? 'bg-white/20 text-white' : 'bg-canvas text-ink'}`}>
              {num(filteredLots.length, lang)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13.5px] font-bold transition cursor-pointer ${
              activeTab === 'orders' ? 'bg-primary-700 text-white shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            <Lock size={15} />
            {T('আমার অর্ডার', 'My orders')}
            <span className={`rounded-full px-2 py-0.5 text-[11px] ${activeTab === 'orders' ? 'bg-white/20 text-white' : 'bg-canvas text-ink'}`}>
              {num(orders.length, lang)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profiles')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13.5px] font-bold transition cursor-pointer ${
              activeTab === 'profiles' ? 'bg-primary-700 text-white shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            <MapPin size={15} />
            {T('জেলা ও উপজেলা ফার্ম প্রোফাইল', 'District & Upazila Farm Profiles')}
            <span className={`rounded-full px-2 py-0.5 text-[11px] ${activeTab === 'profiles' ? 'bg-white/20 text-white' : 'bg-canvas text-ink'}`}>
              {num(filteredProfiles.length, lang)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('buyerProfile')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13.5px] font-bold transition cursor-pointer ${
              activeTab === 'buyerProfile' ? 'bg-primary-700 text-white shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            <Briefcase size={15} />
            {T('ক্রেতা প্রোফাইল ও গিগ', 'Buyer Profile & Gigs')}
            <span className={`rounded-full px-2 py-0.5 text-[11px] ${activeTab === 'buyerProfile' ? 'bg-white/20 text-white' : 'bg-canvas text-ink'}`}>
              {num(buyerGigs.length, lang)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('truck')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13.5px] font-bold transition cursor-pointer ${
              activeTab === 'truck' ? 'bg-primary-700 text-white shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            <Truck size={15} />
            {T('ট্রাক বুক', 'Book a truck')}
          </button>
        </div>

        <Button
          type="button"
          onClick={() => setShowShareModal(true)}
          className="!py-2.5 text-[13.5px]"
        >
          <Plus size={16} />
          {T('ফসল লাইভ শেয়ার করুন (ভুট্টা / গম / সবজি)', 'Share Live Stock (Maize / Wheat / Produce)')}
        </Button>
      </div>

      {/* Bangladesh Division -> District -> Upazila Cascading Selector (shown on Lots & Farmers browse tabs) */}
      {(activeTab === 'lots' || activeTab === 'farmers') && (
      <>
      <Card className="p-4 bg-white border border-border/80">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-[13.5px] font-bold text-ink">
            <MapPin size={15} className="text-primary-700" />
            {T('বাংলাদেশ বিভাগ → জেলা → উপজেলা অনুযায়ী খুঁজুন (৮ বিভাগ · ৬৪ জেলা · ৫০৭ উপজেলা)', 'Browse by Bangladesh Division → District → Upazila (8 Divisions · 64 Districts · 507 Upazilas)')}
          </div>
          {(bdDivision || bdDistrict || bdUpazila) && (
            <button
              type="button"
              onClick={() => { setBdDivision(''); setBdDistrict(''); setBdUpazila(''); setDistrictFilter('all'); setUpazilaFilter('all'); }}
              className="text-[12px] font-bold text-primary-700 hover:underline cursor-pointer"
            >
              {T('সব রিসেট করুন', 'Reset Geo Filter')}
            </button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <select
            aria-label={T('বিভাগ বাছুন', 'Select Division')}
            value={bdDivision}
            onChange={(e) => { setBdDivision(e.target.value); setBdDistrict(''); setBdUpazila(''); setDistrictFilter('all'); setUpazilaFilter('all'); }}
            className="h-10 rounded-xl border border-border bg-canvas px-3 text-[13px] font-semibold text-ink"
          >
            <option value="">{T('সব বিভাগ (৮টি)', 'All Divisions (8)')}</option>
            {bdDivisions.map((d) => <option key={d.en} value={d.en}>{lang === 'bn' ? `${d.bn} (${d.en})` : d.en}</option>)}
          </select>
          <select
            aria-label={T('জেলা বাছুন', 'Select District')}
            value={bdDistrict}
            onChange={(e) => {
              const v = e.target.value;
              setBdDistrict(v);
              setBdUpazila('');
              const match = districtSummaries.find((s) => s.districtId.toLowerCase() === v.toLowerCase());
              setDistrictFilter(match ? match.districtId : 'all');
              setUpazilaFilter('all');
            }}
            className="h-10 rounded-xl border border-border bg-canvas px-3 text-[13px] font-semibold text-ink"
          >
            <option value="">{T(`সব জেলা (${num(bdDistricts.length, 'bn')}টি)`, `All Districts (${bdDistricts.length})`)}</option>
            {bdDistricts.map((d) => <option key={d.en} value={d.en}>{lang === 'bn' ? `${d.bn} (${d.en})` : d.en}</option>)}
          </select>
          <select
            aria-label={T('উপজেলা বাছুন', 'Select Upazila')}
            value={bdUpazila}
            onChange={(e) => {
              const v = e.target.value;
              setBdUpazila(v);
              const matchedProf = farmerProfiles.find((p: FarmerMarketProfile) => p.upazila.en.toLowerCase() === v.toLowerCase());
              setUpazilaFilter(matchedProf ? matchedProf.upazilaId : 'all');
            }}
            className="h-10 rounded-xl border border-border bg-canvas px-3 text-[13px] font-semibold text-ink"
          >
            <option value="">{T(`সব উপজেলা (${num(bdUpazilas.length, 'bn')}টি)`, `All Upazilas (${bdUpazilas.length})`)}</option>
            {bdUpazilas.map((u) => <option key={u.id} value={u.en}>{lang === 'bn' ? `${u.bn} (${u.en})` : u.en}</option>)}
          </select>
        </div>
        {selectedUpazilaInfo && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary-200 bg-primary-50/50 px-3.5 py-2.5 text-[12.5px]">
            <div className="flex flex-wrap items-center gap-2 text-ink">
              <span className="font-bold text-primary-900">
                {lang === 'bn' ? `${selectedUpazilaInfo.bn} (${selectedUpazilaInfo.district.bn}, ${selectedUpazilaInfo.division.bn})` : `${selectedUpazilaInfo.en} (${selectedUpazilaInfo.district.en}, ${selectedUpazilaInfo.division.en})`}
              </span>
              <span className="font-mono text-[11px] text-muted">BBS {selectedUpazilaInfo.code} · {num(selectedUpazilaInfo.areaKm2, lang)} km²</span>
              <span className="text-[11.5px] font-semibold text-primary-800">
                {T('প্রধান ফসল:', 'Crops:')} {selectedUpazilaInfo.primaryCrops.join(', ')}
              </span>
            </div>
            {selectedUpazilaInfo.portal && (
              <a href={selectedUpazilaInfo.portal} target="_blank" rel="noreferrer" className="text-[11.5px] font-bold text-primary-700 underline">
                {T('সরকারি উপজেলা পোর্টাল', 'Upazila Portal')} ↗
              </a>
            )}
          </div>
        )}
      </Card>

      {/* District Stock Summary Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => { setBdDivision(''); setBdDistrict(''); setBdUpazila(''); setDistrictFilter('all'); setUpazilaFilter('all'); }}
          className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-bold transition cursor-pointer ${
            districtFilter === 'all' ? 'border-primary-700 bg-primary-700 text-white' : 'border-border bg-white text-ink hover:border-primary-300'
          }`}
        >
          {T('সব জেলা', 'All Districts')} ({num(farmerProfiles.length, lang)})
        </button>
        {districtSummaries.map((d) => {
          const active = districtFilter === d.districtId;
          return (
            <button
              key={d.districtId}
              type="button"
              onClick={() => {
                setDistrictFilter(active ? 'all' : d.districtId);
                setUpazilaFilter('all');
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition cursor-pointer ${
                active ? 'border-primary-700 bg-primary-700 text-white' : 'border-border bg-white text-ink hover:border-primary-300'
              }`}
            >
              <span>{L(d.district)}</span>
              <span className={`text-[11px] font-mono ${active ? 'text-white/85' : 'text-muted'}`}>
                {num(d.totalKg, lang)} kg
              </span>
              {d.callReadyCount > 0 && (
                <span className={`h-2 w-2 rounded-full ${active ? 'bg-emerald-300' : 'bg-emerald-500'}`} title="Call Available" />
              )}
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <Card className="p-4 bg-white">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-ink">
            <Filter size={15} className="text-primary-600" />
            {T('ফিল্টার', 'Filters')}
          </span>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={T('ভুট্টা, গম, কৃষক বা উপজেলা খুঁজুন…', 'Search maize, wheat, farmer…')}
              className="h-9 w-48 rounded-xl border border-border bg-canvas pl-8 pr-3 text-[13px] outline-none focus:border-primary-400"
            />
          </div>
          <select
            value={cropFilter}
            onChange={(e) => setCropFilter(e.target.value)}
            className="h-9 rounded-xl border border-border bg-canvas px-3 text-[13px] font-semibold"
          >
            <option value="all">{T('সব ফসল', 'All crops')}</option>
            {crops.map((c: any) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select
            value={upazilaFilter}
            onChange={(e) => setUpazilaFilter(e.target.value)}
            className="h-9 rounded-xl border border-border bg-canvas px-3 text-[13px] font-semibold"
          >
            <option value="all">{T('সব উপজেলা', 'All upazilas')}</option>
            {upazilas.map((u: any) => <option key={u} value={u}>{u}</option>)}
          </select>
          <label className="inline-flex items-center gap-2 text-[13px] font-semibold cursor-pointer">
            <input type="checkbox" checked={callOnly} onChange={(e) => setCallOnly(e.target.checked)} className="accent-emerald-700" />
            <Phone size={13} className="text-emerald-700" />
            {T('সরাসরি কল সচল', 'Call Ready')}
          </label>
          {activeTab === 'lots' && (
            <>
              <label className="inline-flex items-center gap-2 text-[13px] font-semibold cursor-pointer">
                <input type="checkbox" checked={freshOnly} onChange={(e) => setFreshOnly(e.target.checked)} className="accent-primary-700" />
                {T('৭২ ঘণ্টা (Express)', 'Express <= 72h')}
              </label>
              <label className="ml-auto flex items-center gap-2 text-[13px] font-semibold">
                <span>{T('সর্বোচ্চ দাম', 'Max Tk/kg')}: ৳{num(maxPrice, lang)}</span>
                <input type="range" min={25} max={150} step={5} value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} className="relative z-10 cursor-pointer accent-primary-700" />
              </label>
            </>
          )}
        </div>
      </Card>
      </>
      )}

      {/* TAB 1: LIVE CROP LOTS */}
      {activeTab === 'lots' && (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredLots.map((lot: HarvestLot) => {
            const express = lot.shelfLifeHours <= 72;
            const prof = profileByFarmerId.get(lot.farmerId);
            const isWatched = watchAlerts.some(
              (w: any) => w.cropId === lot.cropId && w.districtId === (lot.districtId || lot.district.en.toLowerCase()),
            );
            return (
              <Card key={lot.id} className="p-5 flex flex-col justify-between bg-white hover:border-primary-300 transition">
                <div className="space-y-3">
                  <CropPicture
                    crop={lot.cropId}
                    alt={L(lot.crop)}
                    className="h-32 w-full rounded-xl border border-border/60"
                    sizes="320px"
                    fallback={<img src={cropImageFor(lot.cropId, L(lot.crop))} alt={L(lot.crop)} className="h-32 w-full rounded-xl object-cover border border-border/60" />}
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] font-bold text-primary-700">{lot.id}</span>
                      <h2 className="text-[18px] font-bold text-ink">{L(lot.crop)}</h2>
                      <button
                        type="button"
                        onClick={() => prof && setActiveProfile(prof)}
                        className="text-left text-[13px] text-primary-800 hover:underline font-medium cursor-pointer flex items-center gap-1.5"
                      >
                        <span>{L(lot.farmerName)} · {L(lot.upazila)}, {L(lot.district)}</span>
                        {prof?.callAvailable && (
                          <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" title={T('কল সচল', 'Call Available')} />
                        )}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          toggleCropWatch(lot.cropId, lot.districtId || lot.district.en.toLowerCase(), lot.farmGatePriceTk);
                          toast(
                            isWatched ? 'অ্যালার্ট বন্ধ হয়েছে' : `${L(lot.crop)} অ্যালার্ট চালু হয়েছে`,
                            isWatched ? 'Watch alert removed' : `Watching ${lot.crop.en} in ${lot.district.en}`,
                          );
                        }}
                        className={`grid h-7 w-7 place-items-center rounded-full border cursor-pointer ${
                          isWatched ? 'border-amber-400 bg-amber-50 text-amber-700' : 'border-border bg-canvas text-muted hover:text-ink'
                        }`}
                        title={T('দাম ও মজুদ অ্যালার্ট', 'Watch Crop Alert')}
                      >
                        {isWatched ? <BellRing size={13} /> : <Bell size={13} />}
                      </button>
                      <Badge tone="green">{T(`গ্রেড ${lot.grade}`, `Grade ${lot.grade}`)}</Badge>
                    </div>
                  </div>

                  {/* Perishability + Cold Storage + Moisture Badges */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${express ? 'bg-amber-100 text-amber-950' : 'bg-emerald-50 text-emerald-900'}`}>
                      <Clock size={12} />
                      {express
                        ? T(`${num(lot.shelfLifeHours, 'bn')} ঘণ্টা বাকি · Express`, `${lot.shelfLifeHours}h left · Express`)
                        : T(`${num(Math.round(lot.shelfLifeHours / 24), 'bn')}+ দিন`, `${Math.round(lot.shelfLifeHours / 24)}+ days`)}
                    </div>
                    {lot.storageType === 'cold-storage' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-900">
                        <Warehouse size={11} />
                        {T(`কোল্ড স্টোরেজ ${num(lot.storageTempC ?? 4, 'bn')}°সে`, `Cold ${lot.storageTempC ?? 4}°C`)}
                      </span>
                    )}
                    {lot.moisturePct !== undefined && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-canvas border border-border px-2.5 py-1 text-[11px] font-semibold text-ink">
                        {T(`আর্দ্রতা ${num(lot.moisturePct, 'bn')}%`, `${lot.moisturePct}% moisture`)}
                      </span>
                    )}
                  </div>

                  <dl className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-3 text-[13px]">
                    <div>
                      <dt className="text-muted">{T('খামার দর', 'Farm-Gate')}</dt>
                      <dd className="font-bold text-primary-900 text-[16px]">৳{num(lot.farmGatePriceTk, lang)}/kg</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{T('প্রচলিত বাজার', 'Traditional Retail')}</dt>
                      <dd className="line-through text-muted">৳{num(lot.traditionalRetailPriceTk, lang)}/kg</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{T('মজুদ পরিমাণ', 'Available')}</dt>
                      <dd className="font-bold">{num(lot.quantityKg, lang)} kg ({num(Math.round(lot.quantityKg / 40), lang)} {T('মণ', 'md')})</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{T('নিরাপত্তা', 'Verified')}</dt>
                      <dd className="font-semibold text-emerald-700 flex items-center gap-1">
                        <ShieldCheck size={13} />{lot.pesticideSafe ? T('নিরাপদ', 'Safe') : 'Check'}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 pt-3 border-t border-border/60">
                  <Button
                    onClick={() => {
                      setSelectedLot(lot);
                      setOrderQty(Math.min(50, lot.quantityKg));
                    }}
                    className="flex-1 !py-2 text-[13px]"
                  >
                    {T('অর্ডার ও এসক্রো', 'Order & Escrow')}
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setChatLot(lot);
                      setOfferPrice(String(Math.max(10, lot.farmGatePriceTk - 2)));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-canvas px-3 py-2 text-[12.5px] font-bold text-ink hover:bg-primary-50 cursor-pointer"
                  >
                    <MessageSquare size={14} />{T('চ্যাট', 'Chat')}
                  </button>
                  {prof && (
                    <button
                      type="button"
                      onClick={() => setCallProfile(prof)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-[12.5px] font-bold cursor-pointer ${
                        prof.callAvailable
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                          : 'border-border bg-canvas text-muted'
                      }`}
                      title={prof.callAvailable ? T('সরাসরি ফোন কল করুন', 'Direct Phone Call') : T('কল ব্যাক শিডিউল', 'Call Hours')}
                    >
                      <Phone size={14} />{prof.callAvailable ? T('কল', 'Call') : ''}
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* TAB 2: DISTRICT & UPAZILA FARMER PROFILES */}
      {activeTab === 'profiles' && (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredProfiles.map((prof: FarmerMarketProfile) => {
            const farmerLots = lots.filter((l: HarvestLot) => l.farmerId === prof.id && l.quantityKg > 0);
            const totalLiveKg = farmerLots.reduce((sum: number, l: HarvestLot) => sum + l.quantityKg, 0);
            return (
              <Card key={prof.id} className="p-5 flex flex-col justify-between bg-white hover:border-primary-300 transition space-y-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <img
                        src={farmerPortraitFor(prof.id, L(prof.name))}
                        alt={L(prof.name)}
                        className="h-12 w-12 shrink-0 rounded-2xl border border-primary-200 object-cover"
                      />
                      <div>
                        <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-primary-700">
                          <MapPin size={12} />
                          {L(prof.district)} → {L(prof.upazila)} ({L(prof.union)})
                        </div>
                        <h2 className="mt-0.5 text-[19px] font-bold text-ink">{L(prof.name)}</h2>
                        <p className="text-[12px] text-muted">
                          {num(prof.farmSizeDec, lang)} {T('শতক', 'dec')} · {L(prof.soilType)}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[12px] font-bold text-amber-900">
                        <Star size={12} className="fill-amber-500 text-amber-500" /> {num(prof.rating, lang)}
                      </span>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        prof.callAvailable ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${prof.callAvailable ? 'bg-emerald-600' : 'bg-slate-400'}`} />
                        {prof.callAvailable ? T('কল এভেলেবল', 'Call Available') : T('মাঠে ব্যস্ত', 'In Field')}
                      </span>
                    </div>
                  </div>

                  {/* Trust & B2B Metrics */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-canvas p-2.5 text-center text-[11.5px]">
                    <div>
                      <div className="text-muted">{T('ডেলিভারি', 'Fulfillment')}</div>
                      <div className="font-bold text-ink">{num(prof.fulfillmentPct, lang)}%</div>
                    </div>
                    <div>
                      <div className="text-muted">{T('উত্তর সময়', 'Response')}</div>
                      <div className="font-bold text-ink">{num(prof.responseMinutes, lang)}m</div>
                    </div>
                    <div>
                      <div className="text-muted">{T('লাইভ মজুদ', 'Live Stock')}</div>
                      <div className="font-bold text-primary-800">{num(totalLiveKg, lang)} kg</div>
                    </div>
                  </div>

                  {/* Crops Grown & Live Lots */}
                  <div className="space-y-1.5">
                    <div className="text-[11.5px] font-bold uppercase tracking-wider text-muted flex items-center gap-1">
                      <Sprout size={12} className="text-primary-600" />
                      {T('উৎপাদিত ফসল ও লাইভ মজুদ', 'Crops Grown & Live Stock')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {prof.cropsGrown.map((c) => {
                        const liveLot = farmerLots.find((l: HarvestLot) => l.cropId === c.cropId);
                        return (
                          <span
                            key={c.cropId}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11.5px] font-semibold ${
                              liveLot ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950' : 'border-border bg-canvas text-ink'
                            }`}
                          >
                            {L(c.crop)}
                            {liveLot && <b className="text-primary-800">· {num(liveLot.quantityKg, lang)}kg</b>}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <p className="rounded-xl bg-primary-50/50 p-2.5 text-[12.5px] leading-5 text-primary-950">
                    “{L(prof.liveNote)}”
                  </p>

                  {/* Past Harvest History */}
                  {Array.isArray((prof as any).pastHistory) && (
                    <div className="rounded-xl border border-border bg-canvas/70 p-2.5 text-[11.5px] space-y-1">
                      <div className="font-bold text-ink">{T('পাস্ট হার্ভেস্ট হিস্ট্রি (গত ৩ মৌসুম)', 'Past Harvest History (Last 3 Seasons)')}</div>
                      {(prof as any).pastHistory.map((h: any, idx: number) => (
                        <div key={idx} className="flex items-center justify-between text-muted">
                          <span>{L(h.season)} · {L(h.crop)}</span>
                          <span className="font-mono font-semibold text-ink">{num(h.qtyKg, lang)} kg · {T(`গ্রেড ${h.grade}`, `Grade ${h.grade}`)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-3 border-t border-border/60">
                  <Button
                    type="button"
                    onClick={() => savePreBook(prof.id, L(prof.name), prof.cropsGrown[0] || 'tomato', 250)}
                    variant={preBooks[prof.id] ? 'secondary' : 'primary'}
                    className="w-full !py-2 text-[12px]"
                  >
                    <Sparkles size={13} />
                    {preBooks[prof.id]
                      ? T(`অগ্রিম বুকড (${preBooks[prof.id].crop} · ${num(preBooks[prof.id].qtyKg, 'bn')} kg)`, `Pre-Booked (${preBooks[prof.id].crop} · ${preBooks[prof.id].qtyKg} kg)`)
                      : totalLiveKg === 0
                        ? T('এই মুহূর্তে ফসল নেই — আগ্রহ/অগ্রিম বুক করুন', 'No stock now — Express Interest & Pre-Book')
                        : T('পরবর্তী মৌসুমের ফসল বুক/আগ্রহ রাখুন', 'Pre-Book / Express Interest')}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setActiveProfile(prof)}
                    className="flex-1 !py-2 text-[12.5px]"
                  >
                    {T('প্রোফাইল ও মজুদ', 'Profile & Stock')}
                  </Button>
                  <button
                    type="button"
                    onClick={() => openFarmerChat(prof.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-border bg-canvas px-2.5 py-2 text-[12.5px] font-bold text-ink hover:bg-primary-50 cursor-pointer"
                  >
                    <MessageSquare size={14} />{T('চ্যাট', 'Chat')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCallProfile(prof)}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-[12.5px] font-bold cursor-pointer ${
                      prof.callAvailable ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-border bg-canvas text-muted'
                    }`}
                  >
                    <PhoneCall size={14} />{T('কল', 'Call')}
                  </button>
                  <button
                    type="button"
                    onClick={() => shareProfileLiveStock(prof)}
                    className="inline-flex items-center gap-1 rounded-xl border border-border bg-canvas px-2.5 py-2 text-[12.5px] font-bold text-ink hover:bg-primary-50 cursor-pointer"
                    title={T('লাইভ মজুদ শেয়ার করুন', 'Share Live Stock')}
                  >
                    <Share2 size={14} />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Truck booking for the buyer (ride-app style; components/truck/BookTruck.jsx) */}
      {activeTab === 'truck' && (
        <BookTruck customer={{ id: activeBuyer.id, role: 'buyer', name: L(activeBuyer.name) }} start={{ upazila: 'godagari' }} />
      )}

      {/* Buyer Custom Profile & Gigs Tab */}
      {activeTab === 'buyerProfile' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5 sm:p-6 space-y-4 bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <h2 className="flex items-center gap-2 text-[19px] font-bold text-ink">
                <UserCheck size={19} className="text-primary-700" />
                {T('আমার কাস্টম ক্রেতা প্রোফাইল', 'My Custom Buyer Profile')}
              </h2>
              <Badge tone="green">{T('ফড়িয়াবিহীন সরাসরি', 'Direct · Zero Middlemen')}</Badge>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-[12.5px] font-semibold text-muted">
                {T('ক্রেতা / প্রতিষ্ঠানের নাম', 'Buyer / Business Name')}
                <input
                  value={buyerCustom.name}
                  onChange={(e) => setBuyerCustom((p: any) => ({ ...p, name: e.target.value }))}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-canvas px-3 text-[13.5px] text-ink"
                />
              </label>
              <label className="text-[12.5px] font-semibold text-muted">
                {T('ফোন নম্বর', 'Phone Number')}
                <input
                  value={buyerCustom.phone}
                  onChange={(e) => setBuyerCustom((p: any) => ({ ...p, phone: e.target.value }))}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-canvas px-3 text-[13.5px] text-ink"
                />
              </label>
              <label className="text-[12.5px] font-semibold text-muted">
                {T('বিভাগ', 'Division')}
                <select
                  value={buyerCustom.division}
                  onChange={(e) => setBuyerCustom((p: any) => ({ ...p, division: e.target.value, district: '', upazila: '' }))}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-canvas px-3 text-[13.5px] text-ink"
                >
                  {bdDivisions.map((d) => <option key={d.en} value={d.en}>{lang === 'bn' ? `${d.bn} (${d.en})` : d.en}</option>)}
                </select>
              </label>
              <label className="text-[12.5px] font-semibold text-muted">
                {T('জেলা', 'District')}
                <select
                  value={buyerCustom.district}
                  onChange={(e) => setBuyerCustom((p: any) => ({ ...p, district: e.target.value, upazila: '' }))}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-canvas px-3 text-[13.5px] text-ink"
                >
                  <option value="">{T('জেলা বাছুন', 'Select District')}</option>
                  {getDistricts(buyerCustom.division).map((d) => <option key={d.en} value={d.en}>{lang === 'bn' ? `${d.bn} (${d.en})` : d.en}</option>)}
                </select>
              </label>
              <label className="text-[12.5px] font-semibold text-muted sm:col-span-2">
                {T('উপজেলা', 'Upazila')}
                <select
                  value={buyerCustom.upazila}
                  onChange={(e) => setBuyerCustom((p: any) => ({ ...p, upazila: e.target.value }))}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-canvas px-3 text-[13.5px] text-ink"
                >
                  <option value="">{T('উপজেলা বাছুন', 'Select Upazila')}</option>
                  {getUpazilas(buyerCustom.district, buyerCustom.division).map((u) => <option key={u.id} value={u.en}>{lang === 'bn' ? `${u.bn} (${u.en})` : u.en}</option>)}
                </select>
              </label>
            </div>
            <Button
              type="button"
              onClick={() => {
                try { localStorage.setItem('agros_buyer_custom_profile', JSON.stringify(buyerCustom)); } catch { /* noop */ }
                toast('ক্রেতা প্রোফাইল সংরক্ষিত হয়েছে', 'Custom buyer profile saved');
              }}
            >
              {T('প্রোফাইল সংরক্ষণ করুন', 'Save Buyer Profile')}
            </Button>
          </Card>

          <Card className="p-5 sm:p-6 space-y-4 bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <h2 className="flex items-center gap-2 text-[19px] font-bold text-ink">
                <Briefcase size={19} className="text-primary-700" />
                {T('ক্রেতার ক্রয় গিগ (Gig Details)', 'Buyer Demand Gigs & Requirements')}
              </h2>
              <Badge tone="amber">{num(buyerGigs.length, lang)} {T('টি গিগ', 'Active')}</Badge>
            </div>
            <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
              {buyerGigs.map((g: any) => (
                <div key={g.id} className="rounded-xl border border-border bg-canvas p-3 text-[13px]">
                  <div className="flex items-center justify-between gap-2 font-bold text-ink">
                    <span>{g.crop} · {num(g.qtyKg, lang)} kg</span>
                    <span className="text-primary-800">৳{num(g.targetTk, lang)}/kg</span>
                  </div>
                  <div className="mt-0.5 text-[12px] text-muted">
                    {g.upazila}, {g.district} ({g.division}) · {g.tier === 'local-hub' ? T('টিয়ার ১: ভ্যানিং', 'Tier 1: Vanning') : g.tier === 'pooled-truck' ? T('টিয়ার ২: উপজেলা পুল', 'Tier 2: Upazila Hub') : T('টিয়ার ৩: জেলা/পার্টনার ফ্লিট', 'Tier 3: District Partner')}
                  </div>
                  {g.note && <p className="mt-1 text-[12px] text-ink/80">{g.note}</p>}
                </div>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-3 pt-2 border-t border-border">
              <input
                value={gigDraft.crop}
                onChange={(e) => setGigDraft((d) => ({ ...d, crop: e.target.value }))}
                placeholder={T('ফসলের নাম', 'Crop')}
                className="h-9 rounded-xl border border-border bg-canvas px-2.5 text-[12.5px]"
              />
              <input
                type="number"
                value={gigDraft.qtyKg}
                onChange={(e) => setGigDraft((d) => ({ ...d, qtyKg: Number(e.target.value) || 100 }))}
                placeholder="kg"
                className="h-9 rounded-xl border border-border bg-canvas px-2.5 text-[12.5px]"
              />
              <Button
                type="button"
                onClick={() => {
                  const next = [{ id: `GIG-${Date.now().toString().slice(-3)}`, ...gigDraft, division: buyerCustom.division || 'Dhaka', district: buyerCustom.district || 'Dhaka', upazila: buyerCustom.upazila || 'Dhamrai' }, ...buyerGigs];
                  setBuyerGigs(next);
                  try { localStorage.setItem('agros_buyer_gigs', JSON.stringify(next)); } catch { /* noop */ }
                  toast('নতুন ক্রেতা গিগ প্রকাশ হয়েছে', 'New buyer gig posted');
                }}
                className="!py-1.5 text-[12.5px]"
              >
                <Plus size={14} />{T('গিগ পোস্ট করুন', 'Post Gig')}
              </Button>
            </div>
          </Card>

          {/* B2B Buyer Hub Bid Matrix */}
          <Card className="p-5 sm:p-6 space-y-3 bg-white lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <h2 className="text-[18px] font-bold text-ink">{T('বায়ার হাব বিড ম্যাট্রিক্স (১,০০০ কেজি নেট আয়)', 'B2B Buyer Hub Bid Matrix (1,000 kg Net-to-Farmer)')}</h2>
              <Badge tone="green">{T('Q10 ও পরিবহন খরচ সমন্বিত', 'Q10 Loss & Freight Adjusted')}</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-border text-[11.5px] text-muted">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-3">{T('ক্রেতা হাব', 'Buyer Hub')}</th>
                    <th className="py-2 pr-3">{T('দর (Gross)', 'Gross Bid')}</th>
                    <th className="py-2 pr-3">{T('ভাড়া + ক্ষতি', 'Freight')}</th>
                    <th className="py-2 pr-3">{T('কৃষকের নেট', 'Net to Farmer')}</th>
                    <th className="py-2">{T('মোট লট', 'Lot Total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {hubBids.map((b, idx) => (
                    <tr key={b.id} className="border-b border-border/50">
                      <td className="py-2 pr-3 font-bold">{idx === 0 ? <Badge tone="green">Best</Badge> : `#${idx + 1}`}</td>
                      <td className="py-2 pr-3 font-semibold text-ink">{L(b.name)} <span className="text-[11px] text-muted">({b.km} km)</span></td>
                      <td className="py-2 pr-3 font-mono">৳{num(b.grossTk, lang)}</td>
                      <td className="py-2 pr-3 font-mono text-red-700">−৳{num(b.freightPerKg, lang)}</td>
                      <td className="py-2 pr-3 font-mono font-bold text-primary-800">৳{num(b.netTkPerKg, lang)}/kg</td>
                      <td className="py-2 font-mono font-bold">৳{num(b.lotTotalTk, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Financial Circuit Breaker + Warehouse-Receipt Credit Underwriting */}
          <Card className="p-5 sm:p-6 space-y-3 bg-white">
            <h2 className="text-[17px] font-bold text-ink">{T('স্পট বনাম কোল্ড-স্টোরেজ সার্কিট ব্রেকার', 'Spot-vs-Storage Financial Circuit Breaker')}</h2>
            <div className="grid grid-cols-3 gap-2 text-[12px]">
              <div className="rounded-xl border border-red-200 bg-red-50/70 p-2.5">
                <div className="font-bold text-red-900">{T('ফড়িয়ার দর', 'Faria Spot')}</div>
                <div className="mt-1 font-mono font-bold">৳{num(circuitCheck.spotTotalTk, lang)}</div>
                <div className="text-[11px] text-red-700">{circuitCheck.spotBlocked ? T('খরচের নিচে · ব্লকড', 'Below cost floor · Blocked') : 'OK'}</div>
              </div>
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-2.5">
                <div className="font-bold text-emerald-950">{T('৫-টন পুলড ট্রাক', '5-Ton Pool')}</div>
                <div className="mt-1 font-mono font-bold text-emerald-900">৳{num(circuitCheck.pooledTotalTk, lang)}</div>
                <div className="text-[11px] text-emerald-800">{T('সুপারিশকৃত', 'Recommended')}</div>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-2.5">
                <div className="font-bold text-sky-950">{T('৩০-দিন হিমাগার', '30d Cold Store')}</div>
                <div className="mt-1 font-mono font-bold text-sky-900">৳{num(circuitCheck.storageNetTotalTk, lang)}</div>
                <div className="text-[11px] text-sky-800">ΔΠ +৳{num(circuitCheck.deltaPiVsSpotTk, lang)}</div>
              </div>
            </div>
          </Card>

          <Card className="p-5 sm:p-6 space-y-3 bg-white">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold text-ink">{T('কৃষি ঋণ ও ওয়্যারহাউস-রিসিট স্কোর', 'Agri-Credit Underwriting (UCB / BKB)')}</h2>
              <Badge tone="green">{num(creditProfile.creditScore, lang)} · {creditProfile.band}</Badge>
            </div>
            <div className="text-[13px] font-semibold text-primary-900">
              {T(`সর্বোচ্চ ঋণ: ৳${num(creditProfile.maxLoanTk, 'bn')} (LTV ${num(creditProfile.ltvPct, 'bn')}% · ${num(creditProfile.aprPct, 'bn')}% বার্ষিক · ${num(creditProfile.termMonths, 'bn')} মাস)`, `Eligible Credit: ৳${creditProfile.maxLoanTk.toLocaleString()} (LTV ${creditProfile.ltvPct}% · ${creditProfile.aprPct}% APR · ${creditProfile.termMonths} mo)`)}
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11.5px]">
              {creditProfile.factors.map((f) => (
                <div key={f.key} className="rounded-lg bg-canvas p-2 border border-border/60">
                  <div className="flex justify-between font-semibold"><span>{L(f.label)}</span><span className="font-mono">{f.score}/{f.max}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-border overflow-hidden"><div className="h-full bg-primary-600" style={{ width: `${Math.round((f.score / f.max) * 100)}%` }} /></div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Checkout & 3-Tier Delivery Panel */}
      {selectedLot && (
        <Card className="p-6 border-2 border-primary-500 bg-white shadow-xl space-y-5">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <span className="font-mono text-[11px] font-bold text-primary-700">CHECKOUT · {selectedLot.id}</span>
              <h2 className="text-[20px] font-bold text-ink">{L(selectedLot.crop)} — {L(selectedLot.farmerName)}</h2>
            </div>
            <button type="button" onClick={() => setSelectedLot(null)} className="grid h-8 w-8 place-items-center rounded-full bg-black/5 cursor-pointer"><X size={16} /></button>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-4">
              <label className="block text-[13.5px] font-semibold">
                {T('পরিমাণ (কেজি)', 'Quantity (kg)')}: <b>{num(orderQty, lang)} kg</b>
                {activePricing.discountPct > 0 && (
                  <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                    -{num(activePricing.discountPct, lang)}% {T('বাল্ক ছাড়', 'Bulk Tier')} (৳{num(activePricing.unitPriceTk, lang)}/kg)
                  </span>
                )}
                <input type="range" min={10} max={Math.max(10, selectedLot.quantityKg)} step={10} value={orderQty} onChange={(e) => setOrderQty(Number(e.target.value))} className="mt-1.5 w-full accent-primary-700" />
              </label>

              <div className="space-y-2">
                <div className="text-[13.5px] font-bold text-ink">{T('৩-স্তর ডেলিভারি ও পরিবহন', '3-Tier Delivery Selector')}</div>
                {[
                  { id: 'local-hub', title: T('স্তর ১: একই উপজেলা (ইউনিয়ন হাব / ভ্যান, ৫–১০ কিমি)', 'Tier 1: Same-Upazila (Union Hub / Van, 5–10 km)'), sub: T('৳২.৫/কেজি · একই দিনে', 'Tk 2.5/kg · Same-day') },
                  { id: 'pooled-truck', title: T('স্তর ২: আন্তঃজেলা পুলড ৩–৫ টন ট্রাক (৩,৪০০ / ৫,০০০ কেজি পুল)', 'Tier 2: Inter-District Pooled 3–5 Ton Truck (3,400 / 5,000 kg pooled)'), sub: T('৳৪.৫/কেজি · ইউনিয়ন হাব → সিটি হাব → রাইডার', 'Tk 4.5/kg · Union Hub → City Hub → Rider') },
                  { id: 'bulk-exchange', title: T('স্তর ৩: বাল্ক অফিসার এক্সচেঞ্জ চার্টার্ড ট্রাক', 'Tier 3: Bulk Officer-to-Officer Chartered Exchange'), sub: T('৳৩.২/কেজি · অরিজিন QR → ডেস্টিনেশন QR', 'Tk 3.2/kg · Origin QR → Destination QR') },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTier(opt.id as DeliveryTier)}
                    className={`w-full rounded-xl border p-3 text-left transition cursor-pointer ${tier === opt.id ? 'border-primary-700 bg-primary-50/70' : 'border-border bg-canvas'}`}
                  >
                    <div className="text-[13.5px] font-bold text-ink">{opt.title}</div>
                    <div className="text-[12px] text-muted">{opt.sub}</div>
                    {opt.id === 'pooled-truck' && (
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
                        <div className="h-full bg-primary-600" style={{ width: '68%' }} />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 rounded-2xl bg-canvas p-5">
              <h3 className="text-[16px] font-bold text-ink">{T('মূল্য স্বচ্ছতা ও ডিজিটাল এসক্রো', 'Price Transparency & Digital Escrow')}</h3>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[13px] font-bold text-emerald-950">
                {T(
                  `কৃষক পাচ্ছেন ${num(farmerSharePct, 'bn')}% (৳${num(activePricing.unitPriceTk, 'bn')}/কেজি) — প্রচলিত ফড়িয়া ব্যবস্থায় পান মাত্র ৪৬%`,
                  `Farmer receives ${farmerSharePct}% (Tk ${activePricing.unitPriceTk}/kg) vs. traditional middlemen 46%`,
                )}
              </div>
              <dl className="space-y-1.5 text-[13.5px]">
                <div className="flex justify-between"><dt className="text-muted">{T('ফসলের মূল্য', 'Produce subtotal')}</dt><dd className="font-bold">৳{num(goodsTk, lang)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">{T('পরিবহন খরচ', 'Delivery cost')}</dt><dd className="font-bold">৳{num(deliveryCostTk, lang)}</dd></div>
                <div className="flex justify-between border-t border-border pt-2 text-[16px]"><dt className="font-bold">{T('মোট এসক্রো', 'Total Escrow')}</dt><dd className="font-bold text-primary-900">৳{num(totalTk, lang)}</dd></div>
              </dl>

              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => { setEscrowMethod('held-bkash'); setPaymentChannel('bKash Wallet'); }} className={`rounded-xl border py-2 text-[13px] font-bold cursor-pointer ${escrowMethod === 'held-bkash' && paymentChannel === 'bKash Wallet' ? 'border-rose-600 bg-rose-600 text-white' : 'border-border bg-white'}`}>bKash Escrow</button>
                <button type="button" onClick={() => { setEscrowMethod('held-nagad'); setPaymentChannel('Nagad Wallet'); }} className={`rounded-xl border py-2 text-[13px] font-bold cursor-pointer ${escrowMethod === 'held-nagad' && paymentChannel === 'Nagad Wallet' ? 'border-amber-600 bg-amber-600 text-white' : 'border-border bg-white'}`}>Nagad Escrow</button>
                <div className="col-span-2 grid grid-cols-2 gap-2 pt-1">
                  <select
                    aria-label={T('ব্যাংক বা মোবাইল পেমেন্ট মাধ্যম', 'Bank or Mobile Payment Method')}
                    value={paymentChannel}
                    onChange={(e) => {
                      setPaymentChannel(e.target.value);
                      setEscrowMethod(/nagad|krishi|sonali/i.test(e.target.value) ? 'held-nagad' : 'held-bkash');
                    }}
                    className="col-span-2 h-9 rounded-xl border border-border bg-white px-2.5 text-[12.5px] font-semibold text-ink"
                  >
                    <option value="bKash Wallet">Mobile Wallet: bKash Escrow</option>
                    <option value="Nagad Wallet">Mobile Wallet: Nagad Escrow</option>
                    <option value="Rocket Wallet">Mobile Wallet: Rocket Escrow</option>
                    <option value="Upay Wallet">Mobile Wallet: Upay Escrow</option>
                    <option value="Bangladesh Krishi Bank">Bank Escrow: Bangladesh Krishi Bank (BKB)</option>
                    <option value="Sonali Bank Agri">Bank Escrow: Sonali Bank Agri Desk</option>
                    <option value="UCB Agri Desk">Bank Escrow: UCB Agri Desk (Warehouse Financing)</option>
                    <option value="BRAC Bank">Bank Escrow: BRAC Bank Agribusiness</option>
                    <option value="Dutch-Bangla Bank">Bank Escrow: Dutch-Bangla Bank (DBBL)</option>
                  </select>
                </div>
              </div>

              <Button onClick={submitCheckout} className="w-full">
                <Lock size={15} />
                {T('এসক্রোতে অর্থ লক করুন', 'Pay into Escrow')}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Active Orders & 5-Step Fulfillment Pipeline */}
      <div className="space-y-4">
        <h2 className="text-[20px] font-bold text-ink">{T('আমার অর্ডার ও ডিজিটাল এসক্রো', 'My Orders & Escrow Verification')}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {orders.map((ord: CustomerOrder) => {
            const lot = lots.find((l: HarvestLot) => l.id === ord.lotId);
            const released = ord.escrowStatus === 'released';
            const stepIdx = orderPipelineStep(ord);
            return (
              <Card key={ord.id} className="p-5 bg-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11.5px] font-bold text-primary-700">{ord.id}</span>
                    <div className="text-[16px] font-bold text-ink">{lot ? L(lot.crop) : ord.lotId} · {num(ord.quantityKg, lang)} kg</div>
                  </div>
                  <Badge tone={released ? 'green' : 'amber'}>
                    {released ? T('এসক্রো মুক্ত (কৃষক পেয়েছেন)', 'Escrow Released') : T(`এসক্রো লকড (${ord.escrowStatus === 'held-bkash' ? 'bKash' : 'Nagad'})`, `Locked (${ord.escrowStatus})`)}
                  </Badge>
                </div>

                {/* 5-step Logistics Milestone Pipeline */}
                <div className="grid grid-cols-5 gap-1 pt-1">
                  {PIPELINE_STEPS.map((st, idx) => (
                    <div key={st.en} className="text-center">
                      <div className={`h-1.5 rounded-full ${idx <= stepIdx ? 'bg-emerald-600' : 'bg-border'}`} />
                      <div className={`mt-1 text-[10px] font-semibold ${idx <= stepIdx ? 'text-emerald-900' : 'text-muted'}`}>
                        {lang === 'bn' ? st.bn : st.en}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="text-[13px] text-muted">
                  {T(`মোট: ৳${num(ord.totalTk, 'bn')} · কৃষকের অংশ ${num(ord.farmerSharePct, 'bn')}% · ডেলিভারি OTP: ${ord.otpCode}`, `Total: ৳${ord.totalTk} · Farmer share ${ord.farmerSharePct}% · Delivery OTP: ${ord.otpCode}`)}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPassportOrder(ord)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-primary-300 bg-primary-50 px-3 py-1.5 text-[12.5px] font-bold text-primary-900 cursor-pointer"
                  >
                    <QrCode size={14} />{T('QR পাসপোর্ট দেখুন', 'View QR Passport')}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await dispatchZapierEvent({
                        event: 'buyer_order_escrow',
                        approvedByHuman: true,
                        lang,
                        payload: {
                          orderId: ord.id,
                          crop: lot ? L(lot.crop) : ord.lotId,
                          quantityKg: ord.quantityKg,
                          totalTk: ord.totalTk,
                          escrowStatus: ord.escrowStatus,
                        },
                      });
                      toast(
                        res.ok ? `${ord.id} জ্যাপিয়ারে পাঠানো হয়েছে` : `${ord.id} জ্যাপিয়ার কিউতে সংরক্ষিত হয়েছে`,
                        res.ok ? `${ord.id} dispatched to Zapier` : `${ord.id} logged to Zapier workflow queue`,
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-orange-300 bg-orange-50 px-2.5 py-1.5 text-[12px] font-bold text-orange-950 hover:bg-orange-100 cursor-pointer"
                  >
                    <Sparkles size={13} />{T('জ্যাপিয়ারে পাঠান', 'Dispatch to Zapier')}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await dispatchN8nEvent({
                        event: 'buyer_order_escrow',
                        approvedByHuman: true,
                        lang,
                        payload: {
                          orderId: ord.id,
                          crop: lot ? L(lot.crop) : ord.lotId,
                          quantityKg: ord.quantityKg,
                          totalTk: ord.totalTk,
                          escrowStatus: ord.escrowStatus,
                        },
                      });
                      toast(
                        res.ok ? `${ord.id} n8n-এ পাঠানো হয়েছে` : `${ord.id} n8n কিউতে সংরক্ষিত হয়েছে`,
                        res.ok ? `${ord.id} dispatched to n8n` : `${ord.id} logged to n8n workflow queue`,
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[12px] font-bold text-emerald-950 hover:bg-emerald-100 cursor-pointer"
                  >
                    <Sparkles size={13} />{T('n8n সিঙ্ক', 'n8n Sync')}
                  </button>
                  {!released && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => dispatchTransportDriver(ord.id, ord.deliveryTier)}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-400 bg-amber-50 px-2.5 py-1.5 text-[12px] font-bold text-amber-950 hover:bg-amber-100 cursor-pointer"
                      >
                        <Truck size={13} />{T('পরিবহন বুক করুন', 'Dispatch Pickup Vehicle')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          advanceOrderPipeline(ord.id);
                          toast('ডেলিভারি ধাপ হালনাগাদ হয়েছে', 'Logistics milestone advanced');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-primary-300 bg-white px-2.5 py-1.5 text-[12px] font-bold text-primary-900 hover:bg-primary-50 cursor-pointer"
                      >
                        {T('পরবর্তী ধাপ', 'Next Step')} →
                      </button>
                      <input
                        type="text"
                        value={otpInputs[ord.id] ?? ord.otpCode}
                        onChange={(e) => setOtpInputs((p) => ({ ...p, [ord.id]: e.target.value }))}
                        placeholder="OTP"
                        className="h-8 w-20 rounded-lg border border-border px-2 font-mono text-[12px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          confirmOrderDelivery(ord.id);
                          toast('ডেলিভারি নিশ্চিত: এসক্রো কৃষকের অ্যাকাউন্টে পাঠানো হয়েছে', 'Delivery confirmed: Escrow released to farmer');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-[12px] font-bold text-white cursor-pointer"
                      >
                        <CheckCircle2 size={13} />{T('ডেলিভারি নিশ্চিত করুন', 'Confirm Delivery & Release')}
                      </button>
                    </div>
                  )}
                </div>

                {/* Upazila-to-District Live Vehicle Dispatch Card + Q10 Telemetry */}
                {dispatchedDrivers[ord.id] && (() => {
                  const drv = dispatchedDrivers[ord.id];
                  const tel = driverTelemetry[ord.id] || { tempC: 4, rhPct: 92, shareGps: true };
                  const q10 = q10ShelfLife({ cropId: 'tomato', grade: 'A', tempC: tel.tempC, rhPct: tel.rhPct, tripHours: Math.max(1, Math.round(drv.etaMin / 6)) });
                  return (
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-3 text-[12.5px] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-emerald-950">
                        <span className="flex items-center gap-1.5"><Truck size={14} className="text-emerald-700" /> {drv.driver} · {drv.vehicle}</span>
                        <span className="font-mono text-emerald-800">{drv.stage === 'arrived' ? T('পৌঁছে গেছে', 'Arrived') : drv.stage === 'picked' ? T('পথে আছে', 'Picked Up · En Route') : T(`আসছে (${num(drv.etaMin, 'bn')} মিনিট)`, `ETA ${drv.etaMin} min`)}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-900/90">
                        <span>{drv.plate} · {drv.phone} · Q10: <b>{q10.remainingHours}h</b> ({q10.safeToArrive ? T('নিরাপদ', 'Safe to arrive') : T('ঝুঁকিপূর্ণ', 'Spoilage risk')})</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <label className="inline-flex items-center gap-1 text-[11px]">
                            °C <input type="number" value={tel.tempC} onChange={(e) => setDriverTelemetry((t) => ({ ...t, [ord.id]: { ...tel, tempC: Number(e.target.value) } }))} className="h-6 w-12 rounded border border-emerald-300 bg-white px-1 font-mono" />
                          </label>
                          <label className="inline-flex items-center gap-1 text-[11px]">
                            RH% <input type="number" value={tel.rhPct} onChange={(e) => setDriverTelemetry((t) => ({ ...t, [ord.id]: { ...tel, rhPct: Number(e.target.value) } }))} className="h-6 w-12 rounded border border-emerald-300 bg-white px-1 font-mono" />
                          </label>
                          <button type="button" onClick={() => setDriverTelemetry((t) => ({ ...t, [ord.id]: { ...tel, shareGps: !tel.shareGps } }))} className="rounded border border-emerald-400 bg-white px-1.5 py-0.5 text-[10.5px] font-bold cursor-pointer">
                            {tel.shareGps ? T('GPS ~1km চালু', 'GPS ~1km ON') : T('GPS বন্ধ', 'GPS OFF')}
                          </button>
                          {drv.stage !== 'arrived' && (
                            <button
                              type="button"
                              onClick={() => setDispatchedDrivers((p) => ({ ...p, [ord.id]: { ...drv, stage: drv.stage === 'assigned' ? 'picked' : 'arrived' } }))}
                              className="rounded-lg border border-emerald-400 bg-white px-2 py-0.5 text-[11px] font-bold text-emerald-900 cursor-pointer"
                            >
                              {drv.stage === 'assigned' ? T('ফসল তোলা হয়েছে', 'Mark Picked Up') : T('ক্রেতার কাছে পৌঁছেছে', 'Mark Arrived')}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Escrow Hold Dispute & Bank Agri Desk Resolution */}
                {!released && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-canvas px-3 py-2 text-[12px]">
                    {!orderDisputes[ord.id] ? (
                      <>
                        <span className="text-muted">{T('ডেলিভারি বা মান নিয়ে সমস্যা হলে ব্যাংক এসক্রো ডিসপিউট খুলুন', 'Issue with quality or delivery? Open Bank Escrow Dispute')}</span>
                        <button
                          type="button"
                          onClick={() => setOrderDisputes((d) => ({ ...d, [ord.id]: { reason: 'QUALITY_MISMATCH', status: 'OPEN' } }))}
                          className="rounded-lg border border-red-300 bg-white px-2.5 py-1 font-bold text-red-700 cursor-pointer"
                        >
                          {T('ডিসপিউট খুলুন', 'Open Dispute')}
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="font-bold text-ink">{T('ব্যাংক এসক্রো ডিসপিউট:', 'Bank Dispute:')} {orderDisputes[ord.id].status}</span>
                        {orderDisputes[ord.id].status === 'OPEN' && (
                          <div className="flex gap-1.5">
                            <button type="button" onClick={() => { setOrderDisputes((d) => ({ ...d, [ord.id]: { ...d[ord.id], status: 'RELEASE_TO_FARMER' } })); confirmOrderDelivery(ord.id); }} className="rounded-lg bg-emerald-700 px-2 py-0.5 font-bold text-white cursor-pointer">{T('কৃষককে দিন', 'Release to Farmer')}</button>
                            <button type="button" onClick={() => setOrderDisputes((d) => ({ ...d, [ord.id]: { ...d[ord.id], status: 'REFUND_TO_BUYER' } }))} className="rounded-lg border border-amber-400 bg-amber-50 px-2 py-0.5 font-bold text-amber-950 cursor-pointer">{T('ক্রেতাকে ফেরত', 'Refund Buyer')}</button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* Buyer Post-Delivery Rating & Feedback */}
                {released && (
                  <div className="rounded-xl border border-border bg-canvas p-3 space-y-2 text-[12.5px]">
                    {ord.buyerRating ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-emerald-900">
                          ★ {num(ord.buyerRating, lang)}/5 · {ord.buyerReview || T('ধন্যবাদ!', 'Thank you!')}
                        </span>
                        <Badge tone="green">{T('রিভিউ জমা হয়েছে', 'Reviewed')}</Badge>
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const draft = reviewDrafts[ord.id] || { rating: 5, comment: '' };
                          submitOrderFeedback(ord.id, draft.rating, draft.comment || T('চমৎকার মান ও সময়মতো ডেলিভারি', 'Great quality & on-time delivery'));
                          toast('আপনার রেটিং ও রিভিউ কৃষকের প্রোফাইলে যুক্ত হয়েছে', 'Rating & review added to farmer profile');
                        }}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <span className="font-bold text-ink">{T('রেটিং দিন:', 'Rate farmer:')}</span>
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map((r) => {
                            const cur = reviewDrafts[ord.id]?.rating ?? 5;
                            return (
                              <button
                                key={r}
                                type="button"
                                onClick={() => setReviewDrafts((p) => ({ ...p, [ord.id]: { rating: r, comment: p[ord.id]?.comment || '' } }))}
                                className={`cursor-pointer text-[14px] ${r <= cur ? 'text-amber-500' : 'text-slate-300'}`}
                              >
                                ★
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          value={reviewDrafts[ord.id]?.comment || ''}
                          onChange={(e) => setReviewDrafts((p) => ({ ...p, [ord.id]: { rating: p[ord.id]?.rating ?? 5, comment: e.target.value } }))}
                          placeholder={T('মতামত লিখুন…', 'Short review…')}
                          className="h-8 flex-1 min-w-[140px] rounded-lg border border-border bg-white px-2.5 text-[12px]"
                        />
                        <button type="submit" className="rounded-lg bg-primary-700 px-3 py-1.5 text-[11.5px] font-bold text-white cursor-pointer">
                          {T('জমা দিন', 'Submit')}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </div>

      {/* FARMER PROFILE & LIVE STOCK MODAL */}
      {activeProfile && (
        <div className="fixed inset-0 z-[1850] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-primary-950/60 backdrop-blur-xs" onClick={() => setActiveProfile(null)} />
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-border bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11.5px] font-bold text-primary-700 flex items-center gap-1">
                  <MapPin size={13} /> {L(activeProfile.district)} → {L(activeProfile.upazila)} ({L(activeProfile.union)})
                </div>
                <h3 className="text-[22px] font-bold text-ink">{L(activeProfile.name)}</h3>
                <p className="text-[13px] text-muted">{L(activeProfile.bio)}</p>
              </div>
              <button type="button" onClick={() => setActiveProfile(null)} className="grid h-8 w-8 place-items-center rounded-full bg-black/5 cursor-pointer"><X size={16} /></button>
            </div>

            <div className="flex flex-wrap gap-2">
              {activeProfile.verifiedOfficer && <Badge tone="green"><ShieldCheck size={12} /> {T('অফিসার যাচাইকৃত', 'Officer Verified')}</Badge>}
              {activeProfile.soilTested && <Badge tone="amber">{T('মাটি পরীক্ষিত', 'Soil Tested')}</Badge>}
              <button
                type="button"
                onClick={() => {
                  toggleFarmerCallAvailability(activeProfile.id);
                  setActiveProfile((prev) => prev ? { ...prev, callAvailable: !prev.callAvailable } : null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-bold cursor-pointer ${
                  activeProfile.callAvailable ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-700'
                }`}
              >
                <Phone size={12} />
                {activeProfile.callAvailable ? T('কল এভেলেবল (টগল)', 'Call Available (Toggle)') : T('কল বন্ধ (চালু করুন)', 'Call Off (Enable)')}
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-[13px] font-bold text-ink">{T('বর্তমান লাইভ ফসল ও মজুদ', 'Current Live Crops & Stock')}</div>
              {lots.filter((l: HarvestLot) => l.farmerId === activeProfile.id && l.quantityKg > 0).map((l: HarvestLot) => (
                <div key={l.id} className="flex items-center justify-between rounded-xl border border-border bg-canvas p-3 text-[13px]">
                  <div>
                    <div className="font-bold text-ink">{L(l.crop)}</div>
                    <div className="text-[11.5px] text-muted">{l.id} · {T(`গ্রেড ${l.grade}`, `Grade ${l.grade}`)}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-primary-900">{num(l.quantityKg, lang)} kg ({num(Math.round(l.quantityKg / 40), lang)} {T('মণ', 'md')})</div>
                    <div className="text-[12px] font-semibold text-emerald-700">৳{num(l.farmGatePriceTk, lang)}/kg</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="text-[13px] font-bold text-ink">{T('লাইভ নোট হালনাগাদ করুন', 'Update Live Farm Note')}</div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!noteDraft.trim()) return;
                  updateFarmerLiveNote(activeProfile.id, noteDraft);
                  setActiveProfile((prev) => prev ? { ...prev, liveNote: { en: noteDraft.trim(), bn: noteDraft.trim() } } : null);
                  setNoteDraft('');
                  toast('লাইভ নোট আপডেট হয়েছে', 'Live farm note updated');
                }}
                className="flex gap-2"
              >
                <input
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder={L(activeProfile.liveNote)}
                  className="h-9 flex-1 rounded-xl border border-border bg-canvas px-3 text-[12.5px]"
                />
                <button type="submit" className="rounded-xl bg-primary-700 px-3 text-[12px] font-bold text-white cursor-pointer">
                  {T('সেভ', 'Save')}
                </button>
              </form>
            </div>

            {activeProfile.reviews && activeProfile.reviews.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[13px] font-bold text-ink">{T('ক্রেতাদের রিভিউ', 'Buyer Reviews')}</div>
                {activeProfile.reviews.slice(0, 3).map((rv) => (
                  <div key={rv.id} className="rounded-xl bg-canvas p-2.5 text-[12px]">
                    <div className="font-bold text-ink">★ {num(rv.rating, lang)} · {rv.buyerName}</div>
                    <div className="text-muted">{rv.comment}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
              <Button type="button" onClick={() => shareProfileLiveStock(activeProfile)} className="flex-1 !py-2.5 text-[13px]">
                <Share2 size={15} /> {T('লাইভ মজুদ শেয়ার করুন', 'Share Live Stock')}
              </Button>
              <button
                type="button"
                onClick={() => {
                  const p = activeProfile;
                  setActiveProfile(null);
                  openFarmerChat(p.id);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-canvas px-4 py-2 text-[13px] font-bold text-ink cursor-pointer"
              >
                <MessageSquare size={15} /> {T('চ্যাট', 'Chat')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = activeProfile;
                  setActiveProfile(null);
                  setCallProfile(p);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-[13px] font-bold text-emerald-900 cursor-pointer"
              >
                <PhoneCall size={15} /> {T('ফোন কল', 'Call')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DIRECT CHAT & COUNTER-OFFER MODAL */}
      {liveChatLot && (
        <div className="fixed inset-0 z-[1860] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-primary-950/50" onClick={() => setChatLot(null)} />
          <div className="relative w-full max-w-md rounded-3xl border border-border bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-ink">{T('সরাসরি চ্যাট ও দরদাম', 'Direct Chat & Negotiation')} · {L(liveChatLot.farmerName)}</h3>
                <div className="text-[11.5px] text-muted">{L(liveChatLot.crop)} · ৳{num(liveChatLot.farmGatePriceTk, lang)}/kg</div>
              </div>
              <div className="flex items-center gap-1.5">
                {chatFarmerProfile && (
                  <button
                    type="button"
                    onClick={() => setCallProfile(chatFarmerProfile)}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11.5px] font-bold text-emerald-900 cursor-pointer"
                  >
                    <Phone size={12} /> {T('কল', 'Call')}
                  </button>
                )}
                <button type="button" onClick={() => setChatLot(null)} className="grid h-8 w-8 place-items-center rounded-full bg-black/5 cursor-pointer"><X size={15} /></button>
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-2 rounded-xl bg-canvas p-3 text-[13px]">
              {(liveChatLot.messages || []).length === 0 ? (
                <p className="text-muted">{T('কোনো বার্তা নেই। ফসলের মান, আর্দ্রতা বা পিকআপ নিয়ে কথা বলুন।', 'No messages yet. Ask about moisture, packing, or truck pickup.')}</p>
              ) : (
                liveChatLot.messages?.map((m) => (
                  <div key={m.id} className={`rounded-xl p-2.5 border ${m.senderRole === 'farmer' ? 'bg-emerald-50/70 border-emerald-200' : 'bg-white border-border/60'}`}>
                    <div className="text-[11px] font-bold text-primary-800">{m.sender} · {m.at}</div>
                    {m.offerPriceTk && (
                      <div className="mt-1 inline-block rounded-md bg-amber-100 px-2 py-0.5 text-[11.5px] font-bold text-amber-950">
                        {T('দর প্রস্তাব:', 'Offer:')} ৳{num(m.offerPriceTk, lang)}/kg × {num(m.offerQtyKg ?? 500, lang)} kg
                      </div>
                    )}
                    <div className="mt-0.5">{m.text}</div>
                    {(m.acceptedPriceTk || m.counterPriceTk) && (
                      <button
                        type="button"
                        onClick={() => {
                          const price = m.acceptedPriceTk || m.counterPriceTk || liveChatLot.farmGatePriceTk;
                          const qty = Math.min(liveChatLot.quantityKg, m.agreedQtyKg || 500);
                          setNegotiatedPriceTk(price);
                          setOrderQty(qty);
                          setSelectedLot(liveChatLot);
                          setChatLot(null);
                          toast(`৳${price}/কেজি দরে অর্ডার ফর্ম খোলা হয়েছে`, `Checkout opened at negotiated ৳${price}/kg`);
                        }}
                        className="mt-2 inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <CheckCircle2 size={12} />
                        {T(
                          `অর্ডার লক করুন (৳${num(m.acceptedPriceTk || m.counterPriceTk || 0, 'bn')}/কেজি × ${num(m.agreedQtyKg || 500, 'bn')} কেজি)`,
                          `Accept & Order (৳${m.acceptedPriceTk || m.counterPriceTk}/kg × ${m.agreedQtyKg || 500} kg)`,
                        )}
                      </button>
                    )}
                  </div>
                ))
              )}
              {farmerTyping && (
                <div className="text-[12px] italic text-primary-700 px-1">
                  {T(`${L(liveChatLot.farmerName)} টাইপ করছেন…`, `${L(liveChatLot.farmerName)} is typing…`)}
                </div>
              )}
            </div>

            {/* Quick Reply Chips */}
            <div className="flex flex-wrap gap-1.5">
              {quickReplies.map((qr) => (
                <button
                  key={qr.en}
                  type="button"
                  onClick={() => {
                    sendWithAutoReply(liveChatLot, lang === 'bn' ? qr.bn : qr.en);
                  }}
                  className="rounded-full border border-border bg-canvas px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-primary-400 cursor-pointer"
                >
                  {lang === 'bn' ? qr.bn : qr.en}
                </button>
              ))}
            </div>

            {/* Counter-Offer Bar */}
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/60 p-2 text-[12px]">
              <span className="font-bold text-amber-950 shrink-0">{T('দর প্রস্তাব:', 'Offer:')}</span>
              <input
                type="number"
                value={offerPrice}
                onChange={(e) => setOfferPrice(e.target.value)}
                className="h-7 w-16 rounded-lg border border-border bg-white px-2 font-mono font-bold"
                placeholder="৳/kg"
              />
              <span className="text-muted">×</span>
              <input
                type="number"
                value={offerQty}
                onChange={(e) => setOfferQty(e.target.value)}
                className="h-7 w-20 rounded-lg border border-border bg-white px-2 font-mono font-bold"
                placeholder="kg"
              />
              <button
                type="button"
                onClick={() => {
                  const p = Number(offerPrice) || liveChatLot.farmGatePriceTk;
                  const q = Number(offerQty) || 500;
                  sendWithAutoReply(
                    liveChatLot,
                    T(`আমি ${q} কেজির জন্য ৳${p}/কেজি প্রস্তাব করছি।`, `Proposing ৳${p}/kg for ${q} kg.`),
                    { offerPriceTk: p, offerQtyKg: q },
                  );
                }}
                className="ml-auto rounded-lg bg-amber-600 px-2.5 py-1 font-bold text-white cursor-pointer"
              >
                {T('প্রস্তাব দিন', 'Send Offer')}
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatText.trim()) return;
                sendWithAutoReply(liveChatLot, chatText);
                setChatText('');
              }}
              className="flex gap-2"
            >
              <input value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder={T('বার্তা লিখুন…', 'Message farmer…')} className="h-10 flex-1 rounded-xl border border-border px-3 text-[13px]" />
              <Button type="submit" className="!px-3"><Send size={14} /></Button>
            </form>
          </div>
        </div>
      )}

      {/* DIRECT PHONE CALL SHEET */}
      {callProfile && (
        <div className="fixed inset-0 z-[1880] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-primary-950/60 backdrop-blur-xs" onClick={() => { setCallState('idle'); setCallSeconds(0); setCallProfile(null); }} />
          <div className="relative w-full max-w-sm rounded-3xl border border-border bg-white p-6 shadow-2xl space-y-4 text-center">
            <button type="button" onClick={() => { setCallState('idle'); setCallSeconds(0); setCallProfile(null); }} className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full bg-black/5 cursor-pointer"><X size={15} /></button>
            <div className={`mx-auto grid h-14 w-14 place-items-center rounded-full ${callState === 'connected' ? 'bg-emerald-600 text-white animate-pulse' : callProfile.callAvailable ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
              <PhoneCall size={26} />
            </div>
            <div>
              <div className="text-[12px] font-bold text-primary-700">{L(callProfile.district)} · {L(callProfile.upazila)}</div>
              <h3 className="text-[20px] font-bold text-ink">{L(callProfile.name)}</h3>
              <div className="mt-1 font-mono text-[18px] font-bold text-primary-900">{callProfile.phone}</div>
              {callState === 'connected' ? (
                <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-0.5 font-mono text-[12.5px] font-bold text-emerald-900">
                  ● {T('সংযুক্ত', 'Connected')} · {String(Math.floor(callSeconds / 60)).padStart(2, '0')}:{String(callSeconds % 60).padStart(2, '0')}
                </div>
              ) : (
                <div className="mt-1 text-[12px] text-muted">
                  {callProfile.callAvailable
                    ? T(`এখন কলের জন্য প্রস্তুত · ${callProfile.callHours.bn}`, `Available Now · ${callProfile.callHours.en}`)
                    : T(`এই মুহূর্তে মাঠে ব্যস্ত · কল সময়: ${callProfile.callHours.bn}`, `Busy in field · Call hours: ${callProfile.callHours.en}`)}
                </div>
              )}
            </div>

            {callState === 'connected' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCallMuted((m) => !m)}
                    className={`rounded-xl border py-2 text-[12.5px] font-bold cursor-pointer ${callMuted ? 'border-amber-400 bg-amber-50 text-amber-900' : 'border-border bg-canvas text-ink'}`}
                  >
                    {callMuted ? T('মিউট চালু', 'Muted') : T('মিউট করুন', 'Mute')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCallState('idle');
                      setCallSeconds(0);
                      toast('কল সম্পন্ন হয়েছে ও লগে সংরক্ষিত হয়েছে', 'Call ended & saved to call log');
                    }}
                    className="rounded-xl bg-rose-600 py-2 text-[12.5px] font-bold text-white cursor-pointer"
                  >
                    {T('কল শেষ করুন', 'End Call')}
                  </button>
                </div>
                <div className="space-y-1.5 text-left">
                  <div className="text-[11px] font-bold uppercase text-muted">{T('কলের ফলাফল চ্যাটে পাঠান', 'Log Call Outcome to Chat')}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { bn: 'পিকআপ সময় নিশ্চিত হয়েছে', en: 'Pickup time confirmed' },
                      { bn: 'ফোনে দাম চূড়ান্ত হয়েছে', en: 'Price agreed on call' },
                      { bn: 'নমুনা ও আর্দ্রতা যাচাই হয়েছে', en: 'Sample & moisture verified' },
                    ].map((out) => (
                      <button
                        key={out.en}
                        type="button"
                        onClick={() => {
                          const targetLot = lots.find((l: HarvestLot) => l.farmerId === callProfile.id);
                          if (targetLot) {
                            sendLotMessage(targetLot.id, L(activeBuyer.name), `📞 ${lang === 'bn' ? out.bn : out.en}`, { senderRole: 'buyer' });
                          }
                          toast(lang === 'bn' ? out.bn : out.en, out.en);
                        }}
                        className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-900 cursor-pointer"
                      >
                        + {lang === 'bn' ? out.bn : out.en}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`tel:${callProfile.phone.replace(/[^\d+]/g, '')}`}
                  onClick={() => {
                    logFarmerCall(callProfile.id, callProfile.name.en, callProfile.phone);
                    setCallSeconds(0);
                    setCallState('connected');
                    toast('কল সংযুক্ত হচ্ছে…', 'Connecting direct call…');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-[13px] font-bold text-white hover:bg-emerald-800"
                >
                  <Phone size={15} /> {T('সরাসরি কল করুন', 'Call Now')}
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(callProfile.phone);
                    toast('নম্বর কপি হয়েছে', 'Phone number copied');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-canvas px-4 py-2.5 text-[13px] font-bold text-ink cursor-pointer"
                >
                  <Copy size={15} /> {T('নম্বর কপি', 'Copy')}
                </button>
              </div>
            )}

            {callLogs.length > 0 && (
              <div className="rounded-xl bg-canvas p-2.5 text-left text-[11.5px] text-muted">
                <div className="font-bold text-ink mb-1">{T('সাম্প্রতিক কল লগ', 'Recent Call Log')}</div>
                {callLogs.slice(0, 2).map((c: any) => (
                  <div key={c.id} className="flex justify-between"><span>{c.farmerName}</span><span className="font-mono">{c.at}</span></div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* LIVE STOCK PUBLISHER MODAL */}
      {showShareModal && (
        <div className="fixed inset-0 z-[1870] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-primary-950/60 backdrop-blur-xs" onClick={() => setShowShareModal(false)} />
          <form onSubmit={handlePublishLiveStock} className="relative w-full max-w-md rounded-3xl border border-border bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-ink text-[17px]">
                <Sparkles size={18} className="text-primary-600" />
                {T('লাইভ ফসল মজুদ শেয়ার করুন', 'Share Live Crop Stock')}
              </div>
              <button type="button" onClick={() => setShowShareModal(false)} className="grid h-8 w-8 place-items-center rounded-full bg-black/5 cursor-pointer"><X size={15} /></button>
            </div>

            <div className="space-y-3 text-[13px]">
              <label className="block font-semibold">
                {T('কৃষক ও উপজেলা নির্বাচন করুন', 'Select Farmer & Upazila')}
                <select value={shareFarmerId} onChange={(e) => setShareFarmerId(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-border bg-canvas px-3 font-semibold">
                  {farmerProfiles.map((p: FarmerMarketProfile) => (
                    <option key={p.id} value={p.id}>{L(p.name)} — {L(p.upazila)}, {L(p.district)}</option>
                  ))}
                </select>
              </label>

              <label className="block font-semibold">
                {T('ফসলের নাম (ভুট্টা, গম, ইত্যাদি)', 'Crop (Maize, Wheat, etc.)')}
                <select
                  value={shareCropId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setShareCropId(id);
                    const c = CROP_CATALOG.find((x) => x.id === id);
                    if (c) setSharePrice(c.defaultPrice);
                  }}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-canvas px-3 font-semibold"
                >
                  {CROP_CATALOG.map((c) => (
                    <option key={c.id} value={c.id}>{lang === 'bn' ? c.bn : c.en}</option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block font-semibold">
                  {T('পরিমাণ (কেজি)', 'Quantity (kg)')}
                  <input type="number" min={50} step={50} value={shareQty} onChange={(e) => setShareQty(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-border bg-canvas px-3 font-bold" />
                </label>
                <label className="block font-semibold">
                  {T('খামার দর (৳/কেজি)', 'Price (Tk/kg)')}
                  <input type="number" min={10} value={sharePrice} onChange={(e) => setSharePrice(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-border bg-canvas px-3 font-bold" />
                </label>
              </div>

              <label className="block font-semibold">
                {T('সংরক্ষণ অবস্থা', 'Storage Status')}
                <select value={shareStorage} onChange={(e) => setShareStorage(e.target.value as any)} className="mt-1 h-10 w-full rounded-xl border border-border bg-canvas px-3 font-semibold">
                  <option value="farm-gate">{T('খামার প্রাঙ্গণ (Farm-Gate)', 'Farm-Gate')}</option>
                  <option value="union-hub">{T('ইউনিয়ন হাব (Union Hub)', 'Union Hub')}</option>
                  <option value="cold-storage">{T('কোল্ড স্টোরেজ (৪°সে)', 'Cold Storage (4°C)')}</option>
                </select>
              </label>
            </div>

            <Button type="submit" className="w-full">
              <Share2 size={15} /> {T('লাইভ বাজারে প্রকাশ করুন', 'Publish Live to Market')}
            </Button>
          </form>
        </div>
      )}

      {passportOrder && (
        <QrPassportModal
          order={passportOrder}
          lot={lots.find((l: HarvestLot) => l.id === passportOrder.lotId)}
          onClose={() => setPassportOrder(null)}
          T={T}
        />
      )}
      <div className="mt-8 space-y-6">
        <TradeInvoiceCard roleBadge={T('বায়ার / পাইকারি ক্রেতা', 'Buyer / Wholesale')} />
        <OrderTrackerCard roleLabel={T('বায়ার / কাস্টমার', 'Buyer / Customer')} />
      </div>
    </div>
  );
}
