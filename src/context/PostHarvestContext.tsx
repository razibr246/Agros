import { createContext, useContext, useEffect, useState } from 'react';
import {
  BUYER_ACCOUNTS,
  SEED_BALANCES,
  SEED_FARMER_PROFILES,
  SEED_LOTS,
  SEED_ORDERS,
  SEED_TRANSFERS,
} from '../data/postHarvestSeed';
import type {
  BuyerAccount,
  CommunityPost,
  CropWatchAlert,
  CustomerOrder,
  DeliveryTier,
  ExchangeTransfer,
  FarmerMarketProfile,
  HarvestLot,
  UpazilaBalance,
} from '../types/postHarvest';
import { sha256Hex } from '../engine/packets';
import { mergePosts, packPosts, samplePosts, setPoolKg, toggleLike, trimMedia } from '../engine/chatal';
import { enqueueAction, flushQueue } from '../engine/offlineQueue';

const STORAGE_KEY = 'agros_post_harvest_v2';
const QUEUE_KEY = 'agros_offline_queue_v1';

function loadQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

interface PostHarvestState {
  lots: HarvestLot[];
  balances: UpazilaBalance[];
  transfers: ExchangeTransfer[];
  orders: CustomerOrder[];
  posts: CommunityPost[];
  buyers: BuyerAccount[];
  activeBuyerId: string;
  farmerProfiles: FarmerMarketProfile[];
  watchAlerts: CropWatchAlert[];
  callLogs: { id: string; farmerId: string; farmerName: string; phone: string; at: string }[];
}

const DEFAULT_STATE: PostHarvestState = {
  lots: SEED_LOTS,
  balances: SEED_BALANCES,
  transfers: SEED_TRANSFERS,
  orders: SEED_ORDERS,
  posts: samplePosts(),
  buyers: BUYER_ACCOUNTS,
  activeBuyerId: BUYER_ACCOUNTS[0].id,
  farmerProfiles: SEED_FARMER_PROFILES,
  watchAlerts: [],
  callLogs: [],
};

function loadState(): PostHarvestState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw);
    return {
      lots: Array.isArray(parsed.lots) ? parsed.lots : DEFAULT_STATE.lots,
      balances: Array.isArray(parsed.balances) ? parsed.balances : DEFAULT_STATE.balances,
      transfers: Array.isArray(parsed.transfers) ? parsed.transfers : DEFAULT_STATE.transfers,
      orders: Array.isArray(parsed.orders) ? parsed.orders : DEFAULT_STATE.orders,
      posts: mergePosts(parsed.posts),
      buyers: Array.isArray(parsed.buyers) ? parsed.buyers : DEFAULT_STATE.buyers,
      activeBuyerId: parsed.activeBuyerId || DEFAULT_STATE.activeBuyerId,
      farmerProfiles: Array.isArray(parsed.farmerProfiles) ? parsed.farmerProfiles : DEFAULT_STATE.farmerProfiles,
      watchAlerts: Array.isArray(parsed.watchAlerts) ? parsed.watchAlerts : [],
      callLogs: Array.isArray(parsed.callLogs) ? parsed.callLogs : [],
    };
  } catch {
    return DEFAULT_STATE;
  }
}

// what is saved: everything as it is, but of the sample posts only what this person did to them
const pack = (state: PostHarvestState) => JSON.stringify({ ...state, posts: packPosts(state.posts) });

const PostHarvestContext = createContext<any>(null);

export function PostHarvestProvider({ children }: { children: any }) {
  const [state, setState] = useState<PostHarvestState>(loadState);
  const [backendMode, setBackendMode] = useState<'demo' | 'live'>('demo');
  const [backendMissing, setBackendMissing] = useState<string[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<any[]>(loadQueue);

  useEffect(() => {
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(offlineQueue));
    } catch {
      // ignore quota errors
    }
  }, [offlineQueue]);

  const queueMutation = (endpoint: string, op: string, payload: Record<string, any>) => {
    setOfflineQueue((q) => enqueueAction(q, { endpoint, op, payload }));
  };

  const syncOfflineQueue = async () => {
    if (offlineQueue.length === 0) return { flushed: 0, remaining: [] };
    if (backendMode !== 'live') {
      setOfflineQueue([]);
      return { flushed: offlineQueue.length, remaining: [] };
    }
    const res = await flushQueue(offlineQueue, async (item) =>
      fetch(item.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': item.idempotencyKey },
        body: JSON.stringify({ op: item.op, ...item.payload }),
      }),
    );
    setOfflineQueue(res.remaining);
    return res;
  };

  useEffect(() => {
    const onOnline = () => {
      syncOfflineQueue().catch(() => {});
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  });

  useEffect(() => {
    let alive = true;
    fetch('/api/market?health=1')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!alive || !j) return;
        if (j.mode === 'live') {
          setBackendMode('live');
          setBackendMissing([]);
        } else {
          setBackendMode('demo');
          setBackendMissing(Array.isArray(j.missing) ? j.missing : []);
        }
      })
      .catch(() => {
        // offline or static preview: stay in demo mode
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    try {
      const next = pack(state);
      if (localStorage.getItem(STORAGE_KEY) !== next) {
        localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  // Real-time cross-tab sync: when a farmer publishes a lot, a buyer places an order, or an officer
  // updates an exchange balance in another tab, update /market, /buyer, /farmer and /officer immediately.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        if (!parsed || !Array.isArray(parsed.lots)) return;
        setState((prev) => (pack(prev) === e.newValue ? prev : loadState()));
      } catch {
        // ignore malformed external write
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const activeBuyer = state.buyers.find((b) => b.id === state.activeBuyerId) || state.buyers[0];

  const selectBuyer = (id: string) => {
    setState((prev) => ({ ...prev, activeBuyerId: id }));
  };

  const createBuyerAccount = (nameText: string, cityText: string, phone: string) => {
    const id = `buyer-${Date.now()}`;
    const acc: BuyerAccount = {
      id,
      name: { en: nameText, bn: nameText },
      type: { en: 'Verified Direct Buyer', bn: 'নিবন্ধিত সরাসরি ক্রেতা' },
      city: { en: cityText || 'Dhaka', bn: cityText || 'ঢাকা' },
      phone: phone || '+8801700-000000',
    };
    setState((prev) => ({
      ...prev,
      buyers: [acc, ...prev.buyers],
      activeBuyerId: id,
    }));
    return acc;
  };

  const listHarvestFromFarmer = async (lotInput: Omit<HarvestLot, 'id' | 'provenanceHash' | 'status'>) => {
    const id = `LOT-${lotInput.upazilaId.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-4)}`;
    const provenanceHash = await sha256Hex({ ...lotInput, id });
    const newLot: HarvestLot = {
      ...lotInput,
      id,
      provenanceHash,
      status: 'available',
      messages: [],
    };
    setState((prev) => ({ ...prev, lots: [newLot, ...prev.lots] }));
    return newLot;
  };

  const sendLotMessage = (
    lotId: string,
    sender: string,
    text: string,
    extra?: {
      senderRole?: 'buyer' | 'farmer';
      offerPriceTk?: number;
      offerQtyKg?: number;
      acceptedPriceTk?: number;
      counterPriceTk?: number;
      agreedQtyKg?: number;
    },
  ) => {
    if (!text.trim()) return;
    setState((prev) => ({
      ...prev,
      lots: prev.lots.map((l) =>
        l.id === lotId
          ? {
              ...l,
              messages: [
                ...(l.messages || []),
                {
                  id: `lm-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                  sender,
                  senderRole: extra?.senderRole || 'buyer',
                  text: text.trim(),
                  at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                  ...(extra?.offerPriceTk ? { offerPriceTk: extra.offerPriceTk } : {}),
                  ...(extra?.offerQtyKg ? { offerQtyKg: extra.offerQtyKg } : {}),
                  ...(extra?.acceptedPriceTk ? { acceptedPriceTk: extra.acceptedPriceTk } : {}),
                  ...(extra?.counterPriceTk ? { counterPriceTk: extra.counterPriceTk } : {}),
                  ...(extra?.agreedQtyKg ? { agreedQtyKg: extra.agreedQtyKg } : {}),
                },
              ],
            }
          : l,
      ),
    }));
  };

  const toggleFarmerCallAvailability = (farmerId: string) => {
    setState((prev) => ({
      ...prev,
      farmerProfiles: prev.farmerProfiles.map((p) =>
        p.id === farmerId ? { ...p, callAvailable: !p.callAvailable, updatedAt: new Date().toISOString() } : p,
      ),
    }));
  };

  const updateFarmerLiveNote = (farmerId: string, noteText: string) => {
    if (!noteText.trim()) return;
    setState((prev) => ({
      ...prev,
      farmerProfiles: prev.farmerProfiles.map((p) =>
        p.id === farmerId
          ? {
              ...p,
              liveNote: { en: noteText.trim(), bn: noteText.trim() },
              updatedAt: new Date().toISOString(),
            }
          : p,
      ),
    }));
  };

  const toggleCropWatch = (cropId: string, districtId: string, maxPriceTk = 100) => {
    setState((prev) => {
      const exists = prev.watchAlerts.find((w) => w.cropId === cropId && w.districtId === districtId);
      if (exists) {
        return { ...prev, watchAlerts: prev.watchAlerts.filter((w) => w.id !== exists.id) };
      }
      const alert: CropWatchAlert = {
        id: `watch-${Date.now()}`,
        cropId,
        districtId,
        maxPriceTk,
        createdAt: new Date().toISOString(),
      };
      return { ...prev, watchAlerts: [alert, ...prev.watchAlerts] };
    });
  };

  const logFarmerCall = (farmerId: string, farmerName: string, phone: string) => {
    setState((prev) => ({
      ...prev,
      callLogs: [
        { id: `call-${Date.now()}`, farmerId, farmerName, phone, at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
        ...prev.callLogs.slice(0, 19),
      ],
    }));
  };

  const placeOrder = ({
    lotId,
    quantityKg,
    deliveryTier,
    deliveryCostTk,
    escrowMethod,
    overrideUnitPriceTk,
  }: {
    lotId: string;
    quantityKg: number;
    deliveryTier: DeliveryTier;
    deliveryCostTk: number;
    escrowMethod: 'held-bkash' | 'held-nagad';
    overrideUnitPriceTk?: number;
  }) => {
    const lot = state.lots.find((l) => l.id === lotId);
    if (!lot) return null;
    const qty = Math.max(1, Math.min(lot.quantityKg, quantityKg));
    const unitPrice = overrideUnitPriceTk && overrideUnitPriceTk > 0 ? overrideUnitPriceTk : lot.farmGatePriceTk;
    const goodsTk = Math.round(qty * unitPrice);
    const totalTk = goodsTk + Math.round(deliveryCostTk);
    const farmerSharePct = totalTk > 0 ? Math.round((goodsTk / totalTk) * 100) : 82;
    const order: CustomerOrder = {
      id: `ORD-2026-${Math.floor(100 + Math.random() * 900)}`,
      lotId,
      buyerName: activeBuyer.name.en,
      buyerUpazila: activeBuyer.city.en,
      quantityKg: qty,
      deliveryTier,
      deliveryCostTk: Math.round(deliveryCostTk),
      totalTk,
      farmerSharePct,
      escrowStatus: escrowMethod,
      originQrScanned: true,
      destinationQrScanned: false,
      otpCode: String(Math.floor(1000 + Math.random() * 9000)),
      createdAt: new Date().toISOString(),
      pipelineStep: deliveryTier === 'pooled-truck' || deliveryTier === 'bulk-exchange' ? 2 : 1,
    };
    setState((prev) => ({
      ...prev,
      orders: [order, ...prev.orders],
      lots: prev.lots.map((l) =>
        l.id === lotId
          ? {
              ...l,
              quantityKg: Math.max(0, l.quantityKg - qty),
              status: deliveryTier === 'pooled-truck' ? 'pooled' : l.status,
            }
          : l,
      ),
    }));
    return order;
  };

  const confirmOrderDelivery = (orderId: string) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId ? { ...o, destinationQrScanned: true, escrowStatus: 'released' } : o,
      ),
    }));
  };

  const claimTransfer = (fromBal: UpazilaBalance, toBal: UpazilaBalance, tons = 5) => {
    const dLat = (fromBal.lat - toBal.lat) * 111;
    const dLng = (fromBal.lng - toBal.lng) * 101;
    const distanceKm = Math.max(35, Math.round(Math.sqrt(dLat * dLat + dLng * dLng)));
    const transportCostPerKgTk = Number((2.2 + distanceKm * 0.009).toFixed(1));
    const newTransfer: ExchangeTransfer = {
      id: `EX-${fromBal.id.toUpperCase().slice(0, 3)}-${toBal.id.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-3)}`,
      fromUpazila: { en: `${fromBal.upazila.en}, ${fromBal.district.en}`, bn: `${fromBal.upazila.bn}, ${fromBal.district.bn}` },
      toUpazila: { en: `${toBal.upazila.en}, ${toBal.district.en}`, bn: `${toBal.upazila.bn}, ${toBal.district.bn}` },
      fromLatLng: [fromBal.lat, fromBal.lng],
      toLatLng: [toBal.lat, toBal.lng],
      fromOfficer: `UAO ${fromBal.upazila.en}`,
      toOfficer: `UAO ${toBal.upazila.en}`,
      crop: fromBal.crop,
      tons,
      distanceKm,
      transportCostPerKgTk,
      shelfLifeHours: fromBal.cropId === 'tomato' ? 48 : 720,
      projectedRetailDropPct: Math.min(24, Math.max(8, Math.round(((toBal.localPriceTk - fromBal.localPriceTk) / Math.max(1, toBal.localPriceTk)) * 35))),
      status: 'matched',
      messages: [
        {
          id: `em-${Date.now()}`,
          senderOfficer: `UAO ${toBal.upazila.en}`,
          role: 'deficit',
          text: `Claimed ${tons} tons for ${toBal.upazila.en}. Origin QR dispatch requested.`,
          at: 'Just now',
        },
      ],
    };
    setState((prev) => ({
      ...prev,
      transfers: [newTransfer, ...prev.transfers],
    }));
    return newTransfer;
  };

  const sendTransferMessage = (transferId: string, senderOfficer: string, role: 'surplus' | 'deficit', text: string) => {
    if (!text.trim()) return;
    setState((prev) => ({
      ...prev,
      transfers: prev.transfers.map((t) =>
        t.id === transferId
          ? {
              ...t,
              messages: [
                ...t.messages,
                { id: `em-${Date.now()}`, senderOfficer, role, text: text.trim(), at: 'Just now' },
              ],
            }
          : t,
      ),
    }));
  };

  const advanceTransferStatus = (transferId: string) => {
    const nextMap: Record<ExchangeTransfer['status'], ExchangeTransfer['status']> = {
      proposed: 'matched',
      matched: 'dispatched',
      dispatched: 'completed',
      completed: 'completed',
    };
    setState((prev) => ({
      ...prev,
      transfers: prev.transfers.map((t) =>
        t.id === transferId ? { ...t, status: nextMap[t.status] } : t,
      ),
    }));
  };

  // Krishi Chatal: rules in engine/chatal.js. Everything here stays on this device.
  const editPost = (id: string, change: (p: any) => any) =>
    setState((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === id ? change(p) : p)) }));

  const addCommunityPost = (post: Partial<CommunityPost> & { body: any; title: any }) => {
    const newPost = {
      ...post,
      id: `POST-${Date.now()}`,
      replies: [],
      likes: 0,
      createdAt: new Date().toISOString(),
    } as CommunityPost;
    setState((prev) => ({ ...prev, posts: trimMedia([newPost, ...prev.posts]) }));
    return newPost;
  };

  const removeCommunityPost = (id: string) =>
    setState((prev) => ({ ...prev, posts: prev.posts.filter((p) => p.id !== id || p.sample) }));
  const setTruckPoolKg = (id: string, kg: number) => editPost(id, (p) => setPoolKg(p, kg));
  const likePost = (id: string) => editPost(id, toggleLike);
  const savePost = (id: string) => editPost(id, (p) => ({ ...p, saved: !p.saved }));
  const addCommunityReply = (id: string, reply: any) =>
    editPost(id, (p) => ({
      ...p,
      replies: [...(p.replies || []), { ...reply, id: `rep-${Date.now()}`, createdAt: new Date().toISOString() }],
    }));

  const advanceOrderPipeline = (orderId: string) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => {
        if (o.id !== orderId) return o;
        const cur = typeof o.pipelineStep === 'number' ? o.pipelineStep : (o.deliveryTier === 'pooled-truck' ? 2 : 1);
        const next = Math.min(4, cur + 1);
        return {
          ...o,
          pipelineStep: next,
          ...(next === 4 ? { destinationQrScanned: true, escrowStatus: 'released' as const } : {}),
        };
      }),
    }));
  };

  const submitOrderFeedback = (orderId: string, rating: number, reviewText: string) => {
    setState((prev) => {
      const ord = prev.orders.find((o) => o.id === orderId);
      const lot = ord ? prev.lots.find((l) => l.id === ord.lotId) : undefined;
      return {
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId ? { ...o, buyerRating: rating, buyerReview: reviewText.trim() } : o,
        ),
        farmerProfiles: lot
          ? prev.farmerProfiles.map((p) =>
              p.id === lot.farmerId
                ? {
                    ...p,
                    rating: Number(((p.rating * 4 + rating) / 5).toFixed(1)),
                    reviews: [
                      {
                        id: `rev-${Date.now()}`,
                        buyerName: prev.buyers.find((b) => b.id === prev.activeBuyerId)?.name.en || 'Buyer',
                        rating,
                        comment: reviewText.trim(),
                        at: 'Just now',
                      },
                      ...(p.reviews || []),
                    ],
                  }
                : p,
            )
          : prev.farmerProfiles,
      };
    });
  };

  const resetPostHarvestDemo = () => {
    setState(DEFAULT_STATE);
  };

  return (
    <PostHarvestContext.Provider
      value={{
        ...state,
        backendMode,
        backendMissing,
        offlineQueueCount: offlineQueue.length,
        queueMutation,
        syncOfflineQueue,
        activeBuyer,
        selectBuyer,
        createBuyerAccount,
        listHarvestFromFarmer,
        sendLotMessage,
        toggleFarmerCallAvailability,
        updateFarmerLiveNote,
        toggleCropWatch,
        logFarmerCall,
        placeOrder,
        confirmOrderDelivery,
        advanceOrderPipeline,
        submitOrderFeedback,
        claimTransfer,
        sendTransferMessage,
        advanceTransferStatus,
        addCommunityPost,
        addCommunityReply,
        setTruckPoolKg,
        removeCommunityPost,
        savePost,
        likePost,
        resetPostHarvestDemo,
      }}
    >
      {children}
    </PostHarvestContext.Provider>
  );
}

export function usePostHarvest() {
  return useContext(PostHarvestContext);
}
