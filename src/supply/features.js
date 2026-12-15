// The three supply roles and the feature pages of each one's app (routes in App.jsx, tabs in layouts/SupplyLayout.jsx).
import { Snowflake, Truck, Landmark, Scale, ReceiptText, Users, HandCoins, Navigation, Route as RouteIcon, Banknote, Lock, LineChart } from 'lucide-react';

export const SUPPLY_ROLES = {
  coldstore: { icon: Snowflake, bn: 'হিমাগার', en: 'Cold storage', bar: 'from-sky-900 via-cyan-800 to-teal-700' },
  driver: { icon: Truck, bn: 'ট্রাক চালক', en: 'Truck driver', bar: 'from-amber-800 via-orange-700 to-rose-700' },
  bank: { icon: Landmark, bn: 'ব্যাংক', en: 'Bank', bar: 'from-emerald-950 via-emerald-800 to-teal-700' },
};

// Each role's feature pages: path under the role, the desk section it shows, icon and name.
export const FEATURES = {
  coldstore: [
    { path: 'stock-in', section: 'stockin', icon: Scale, bn: 'ফসল এল (ওজন)', en: 'Crop in' },
    { path: 'lots', section: 'lots', icon: ReceiptText, bn: 'লট ও রসিদ', en: 'Lots & receipts' },
    { path: 'farmers', section: 'farmers', icon: Users, bn: 'কৃষকের মজুত', en: 'Farmers' },
    { path: 'loans', section: 'loans', icon: HandCoins, bn: 'রসিদে ঋণ', en: 'Loans' },
  ],
  driver: [
    { path: 'requests', section: 'requests', icon: Navigation, bn: 'কাছের অনুরোধ', en: 'Requests' },
    { path: 'trips', section: 'trips', icon: RouteIcon, bn: 'আমার ট্রিপ', en: 'My trips' },
    { path: 'earnings', section: 'earnings', icon: Banknote, bn: 'আয়', en: 'Earnings' },
  ],
  bank: [
    { path: 'escrow', section: 'escrow', icon: Lock, bn: 'এসক্রো', en: 'Escrow' },
    { path: 'loans', section: 'loans', icon: HandCoins, bn: 'রসিদে ঋণ', en: 'Receipt loans' },
    { path: 'ledger', section: 'ledger', icon: LineChart, bn: 'লেনদেনের হিসাব', en: 'Money flow' },
  ],
};
export const HAS_PAPERS = { coldstore: true, driver: true, bank: false };

