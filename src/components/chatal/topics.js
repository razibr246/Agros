// The topics of Krishi Chatal: label, icon, colour, and what the empty box asks for.
import { CircleHelp, Megaphone, Tractor, Truck, Trophy } from 'lucide-react';

export const TOPICS = {
  help: { icon: CircleHelp, tone: 'amber', bn: 'সাহায্য চাই', en: 'Need help', askBn: 'কোন ফসলে, কী দেখছেন, কত দিন ধরে?', askEn: 'Which crop, what do you see, and since when?' },
  'truck-pool': { icon: Truck, tone: 'green', bn: 'একসাথে ট্রাক', en: 'Share a truck', askBn: 'কোথা থেকে কোথায়, কবে ছাড়বে, কী মাল?', askEn: 'From where to where, when, and what load?' },
  work: { icon: Tractor, tone: 'blue', bn: 'যন্ত্র ও কাজের লোক', en: 'Machines & hands', askBn: 'কী লাগবে বা কী দিতে পারেন, কবে, কত জমি?', askEn: 'What do you need or offer, when, and how much land?' },
  'price-pest': { icon: Megaphone, tone: 'coral', bn: 'হাট ও মাঠের খবর', en: 'Haat & field news', askBn: 'নিজের চোখে কী দেখলেন, কোথায়, কবে?', askEn: 'What did you see yourself, where and when?' },
  success: { icon: Trophy, tone: 'mint', bn: 'ভালো খবর', en: 'Good news', askBn: 'কী ভালো হলো? অন্যরাও শিখুক।', askEn: 'What went well? Let others learn from it.' },
};
export const LINKS = {
  price: ['/farmer/hatbazar', 'হাটবাজার ও দাম', 'Haats and prices'], machine: ['/farmer/machines', 'যন্ত্র ভাড়ার খরচ', 'Machine hire costs'],
  dry: ['/farmer/harvest', 'এই সপ্তাহে ধান শুকাবে কি না', 'Will paddy dry this week?'], plan: ['/farmer/plan', 'আপনার জমিতে কোন ফসল', 'Which crop suits your land'],
};
