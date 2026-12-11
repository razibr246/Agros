// Verified offline-first product imagery for every Bangladesh harvest lot.
// Uses crisp, lightweight SVG data URIs so product cards always render with naturalWidth > 0 offline and online.

const CROP_VISUALS = {
  tomato: {
    bg1: '#7f1d1d',
    bg2: '#dc2626',
    accent: '#fca5a5',
    badge: 'Grade A · Vine Ripe',
    bn: 'শীতের টমেটো',
    en: 'Winter Tomato',
    icon: '<circle cx="160" cy="108" r="46" fill="#ef4444"/><circle cx="144" cy="96" r="14" fill="#fca5a5" opacity="0.45"/><path d="M150 62 C158 46, 172 48, 166 64 C178 54, 186 64, 170 72 C164 66, 156 66, 150 62 Z" fill="#15803d"/>',
  },
  potato: {
    bg1: '#78350f',
    bg2: '#b45309',
    accent: '#fde68a',
    badge: 'Cold-Stored · 4°C',
    bn: 'ডায়মন্ড আলু',
    en: 'Diamant Potato',
    icon: '<ellipse cx="152" cy="112" rx="48" ry="34" fill="#d97706"/><ellipse cx="186" cy="96" rx="32" ry="24" fill="#f59e0b"/><circle cx="136" cy="106" r="3.5" fill="#78350f"/><circle cx="164" cy="118" r="3" fill="#78350f"/>',
  },
  mustard: {
    bg1: '#713f12',
    bg2: '#ca8a04',
    accent: '#fef08a',
    badge: 'Oilseed · Sun-Dried',
    bn: 'সরিষা',
    en: 'BARI Mustard',
    icon: '<path d="M160 148 V80" stroke="#15803d" stroke-width="6" stroke-linecap="round"/><circle cx="160" cy="72" r="15" fill="#facc15"/><circle cx="138" cy="90" r="12" fill="#fde047"/><circle cx="182" cy="92" r="12" fill="#eab308"/>',
  },
  maize: {
    bg1: '#3f6212',
    bg2: '#eab308',
    accent: '#fef9c3',
    badge: 'Dry Grain · <13% Moisture',
    bn: 'ভুট্টা',
    en: 'Hybrid Maize',
    icon: '<ellipse cx="160" cy="106" rx="24" ry="48" fill="#facc15"/><path d="M136 116 Q160 156 184 116 L176 150 Q160 162 144 150 Z" fill="#15803d"/>',
  },
  wheat: {
    bg1: '#854d0e',
    bg2: '#d97706',
    accent: '#fef3c7',
    badge: 'BARI Gom · Clean',
    bn: 'গম',
    en: 'BARI Wheat',
    icon: '<path d="M160 150 V64" stroke="#fde68a" stroke-width="5" stroke-linecap="round"/><ellipse cx="148" cy="84" rx="10" ry="6" transform="rotate(-30 148 84)" fill="#fbbf24"/><ellipse cx="172" cy="94" rx="10" ry="6" transform="rotate(30 172 94)" fill="#fbbf24"/><ellipse cx="148" cy="104" rx="10" ry="6" transform="rotate(-30 148 104)" fill="#f59e0b"/>',
  },
  rice: {
    bg1: '#14532d',
    bg2: '#15803d',
    accent: '#bbf7d0',
    badge: 'BRRI Paddy · Sorted',
    bn: 'ধান',
    en: 'BRRI Paddy',
    icon: '<path d="M150 148 Q154 90 184 68" stroke="#fef08a" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse cx="170" cy="80" rx="9" ry="5" fill="#fde047"/><ellipse cx="160" cy="94" rx="9" ry="5" fill="#facc15"/><ellipse cx="154" cy="110" rx="9" ry="5" fill="#fde047"/>',
  },
  lentil: {
    bg1: '#7c2d12',
    bg2: '#ea580c',
    accent: '#fed7aa',
    badge: 'Protein Pulse · Graded',
    bn: 'মসুর ডাল',
    en: 'Red Lentil',
    icon: '<circle cx="146" cy="104" r="14" fill="#fb923c"/><circle cx="172" cy="112" r="14" fill="#f97316"/><circle cx="158" cy="126" r="13" fill="#ea580c"/>',
  },
};

export function cropImageFor(cropId, label = '') {
  const key = String(cropId ?? '').toLowerCase();
  const normalized = key.includes('boro') || key.includes('aman') || key.includes('rice') ? 'rice' : key;
  const spec = CROP_VISUALS[normalized] || CROP_VISUALS.rice;
  const title = (label || spec.en).replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${spec.bg1}"/>
        <stop offset="100%" stop-color="${spec.bg2}"/>
      </linearGradient>
    </defs>
    <rect width="320" height="180" rx="16" fill="url(#g)"/>
    <circle cx="270" cy="36" r="56" fill="${spec.accent}" opacity="0.14"/>
    ${spec.icon}
    <rect x="14" y="14" width="136" height="24" rx="12" fill="rgba(0,0,0,0.38)"/>
    <text x="26" y="30" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#ffffff">${spec.badge}</text>
    <text x="16" y="164" font-family="system-ui,sans-serif" font-size="13" font-weight="700" fill="#ffffff">${title}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
