export type LocalizedText = {
  en: string;
  bn: string;
};

export interface LotMessage {
  id: string;
  sender: string;
  senderRole?: 'buyer' | 'farmer';
  text: string;
  at: string;
  offerPriceTk?: number;
  offerQtyKg?: number;
  acceptedPriceTk?: number;
  counterPriceTk?: number;
  agreedQtyKg?: number;
}

export interface HarvestLot {
  id: string;
  farmerId: string;
  farmerName: LocalizedText;
  upazila: LocalizedText;
  upazilaId: string;
  district: LocalizedText;
  districtId?: string;
  crop: LocalizedText;
  cropId: string;
  quantityKg: number;
  grade: 'A' | 'B' | 'C';
  harvestDate: string;
  shelfLifeHours: number;
  farmGatePriceTk: number;
  traditionalRetailPriceTk: number;
  pesticideSafe: boolean;
  verifiedByOfficer: boolean;
  provenanceHash: string;
  status: 'available' | 'pooled' | 'in-transit' | 'delivered';
  storageType?: 'farm-gate' | 'union-hub' | 'cold-storage';
  storageTempC?: number;
  moisturePct?: number;
  harvestStatus?: 'available' | 'harvesting-now' | 'pre-book';
  bulkDiscountPct?: number;
  messages?: LotMessage[];
}

export interface FarmerCropSummary {
  cropId: string;
  crop: LocalizedText;
  areaDec: number;
}

export interface FarmerMarketProfile {
  id: string;
  name: LocalizedText;
  district: LocalizedText;
  districtId: string;
  upazila: LocalizedText;
  upazilaId: string;
  union: LocalizedText;
  phone: string;
  callAvailable: boolean;
  callHours: LocalizedText;
  whatsappAvailable: boolean;
  farmSizeDec: number;
  soilType: LocalizedText;
  cropsGrown: FarmerCropSummary[];
  rating: number;
  fulfillmentPct: number;
  responseMinutes: number;
  totalTradedTons: number;
  verifiedOfficer: boolean;
  soilTested: boolean;
  bio: LocalizedText;
  liveNote: LocalizedText;
  updatedAt: string;
  reviews?: { id: string; buyerName: string; rating: number; comment: string; at: string }[];
}

export interface CropWatchAlert {
  id: string;
  cropId: string;
  districtId: string;
  maxPriceTk: number;
  createdAt: string;
}

export interface UpazilaBalance {
  id: string;
  upazila: LocalizedText;
  district: LocalizedText;
  lat: number;
  lng: number;
  crop: LocalizedText;
  cropId: string;
  status: 'surplus' | 'balanced' | 'deficit';
  netTons: number;
  localPriceTk: number;
  recommendedTransferTo: string;
}

export interface ExchangeMessage {
  id: string;
  senderOfficer: string;
  role: 'surplus' | 'deficit';
  text: string;
  at: string;
}

export interface ExchangeTransfer {
  id: string;
  fromUpazila: LocalizedText;
  toUpazila: LocalizedText;
  fromLatLng: [number, number];
  toLatLng: [number, number];
  fromOfficer: string;
  toOfficer: string;
  crop: LocalizedText;
  tons: number;
  distanceKm: number;
  transportCostPerKgTk: number;
  shelfLifeHours: number;
  projectedRetailDropPct: number;
  status: 'proposed' | 'matched' | 'dispatched' | 'completed';
  messages: ExchangeMessage[];
}

export type DeliveryTier = 'local-hub' | 'pooled-truck' | 'bulk-exchange';

export interface CustomerOrder {
  id: string;
  lotId: string;
  buyerName: string;
  buyerUpazila: string;
  quantityKg: number;
  deliveryTier: DeliveryTier;
  deliveryCostTk: number;
  totalTk: number;
  farmerSharePct: number;
  escrowStatus: 'held-bkash' | 'held-nagad' | 'released';
  originQrScanned: boolean;
  destinationQrScanned: boolean;
  otpCode: string;
  createdAt: string;
  pipelineStep?: number;
  buyerRating?: number;
  buyerReview?: string;
}

export interface CommunityReply {
  id: string;
  sample?: boolean;
  authorName: LocalizedText | string;
  authorRole: 'farmer' | 'officer';
  look?: Record<string, unknown>;
  avatarId?: string;
  text: LocalizedText | string;
  createdAt?: string;
}

// The board's rules are in src/engine/chatal.js; the sample posts in src/data/chatal_posts.js.
export interface CommunityPost {
  id: string;
  sample?: boolean;
  authorName: LocalizedText;
  authorRole: 'farmer' | 'officer';
  look?: Record<string, unknown>;
  avatarId?: string;
  upazila: LocalizedText;
  upazilaId: string;
  category: 'help' | 'truck-pool' | 'work' | 'price-pest' | 'success';
  title: LocalizedText;
  body: LocalizedText;
  photo?: string | null;
  photoData?: string;
  voiceData?: string;
  voiceDurationSec?: number;
  crop?: LocalizedText | null;
  problem?: { crop: string; id: string } | null;
  links?: string | null;
  poolTargetKg?: number;
  poolCurrentKg?: number;
  myKg?: number;
  replies: CommunityReply[];
  likes: number;
  liked?: boolean;
  saved?: boolean;
  createdAt: string;
}

export interface BuyerAccount {
  id: string;
  name: LocalizedText;
  type: LocalizedText;
  city: LocalizedText;
  phone: string;
}
