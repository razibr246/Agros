// A drawn sack with the fertiliser's own letters (N, P, K ...), so a farmer can tell them apart without a brand's photo.
export default function FertSack({ fert, size = 64 }) {
  const long = fert.short.length > 2;
  return (
    <svg viewBox="0 0 64 72" width={size} height={size * 1.125} aria-hidden="true" className="shrink-0">
      <path d="M12 9 C20 6 44 6 52 9 L55 16 C57 34 57 50 54 65 C40 69 24 69 10 65 C7 50 7 34 9 16 Z" fill="#f4efe2" stroke="#d3c9b0" strokeWidth="1.2" />
      <path d="M9.6 14 H54.4 M12 9 L14 14 M20 7.6 L21 14 M28 7 V14 M36 7 V14 M44 7.6 L43 14 M52 9 L50 14" stroke="#c4b897" strokeWidth="1.3" fill="none" />
      <path d="M8.2 27 C24 30 40 30 55.8 27 L56 49 C40 52 24 52 8 49 Z" fill={fert.colour} />
      <text x="32" y="44" textAnchor="middle" fontFamily="Inter Variable, system-ui, sans-serif" fontWeight="800" fontSize={long ? 14 : 20} fill="#fff">{fert.short}</text>
      <path d="M16 57 H48 M20 61 H44" stroke="#c4b897" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
