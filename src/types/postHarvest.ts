export type LocalizedText = {
  en: string;
  bn: string;
};

export interface HarvestLot {
  id: string;
  farmerId: string;
  farmerName: LocalizedText;
  upazila: LocalizedText;
  upazilaId: string;
  district: LocalizedText;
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
  messages?: { id: string; sender: string; text: string; at: string }[];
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
}

export interface CommunityReply {
  id: string;
  authorName: string;
  authorRole: 'farmer' | 'officer';
  text: string;
  at: string;
}

export interface CommunityPost {
  id: string;
  authorName: LocalizedText;
  authorRole: 'farmer' | 'officer';
  upazila: LocalizedText;
  upazilaId: string;
  category: 'help' | 'truck-pool' | 'price-pest' | 'success';
  title: LocalizedText;
  body: LocalizedText;
  voiceDurationSec?: number;
  crop?: LocalizedText;
  poolTargetKg?: number;
  poolCurrentKg?: number;
  verifiedReply?: LocalizedText;
  replies: CommunityReply[];
  likes: number;
  createdAt: string;
}

export interface BuyerAccount {
  id: string;
  name: LocalizedText;
  type: LocalizedText;
  city: LocalizedText;
  phone: string;
}
