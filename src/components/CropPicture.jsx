// A crop's own photo, bundled with the app (works offline), filling its box. No text sits on the picture (the user
// asked for clean images, 14 Dec 2026): the author and licence are its tooltip and are listed on /credits.
// `credit` is still accepted from older callers and ignored. Returns `fallback` when the crop has no photo. Data: data/cropPhotos.js. For the live
// "crop growing in the field" photo with its place name, use CropPhoto.jsx.
import { cropPhotoFor } from '../data/cropPhotos';

export default function CropPicture({ crop, alt = '', className = '', sizes = '240px', credit: _credit, fallback = null }) {
  const p = cropPhotoFor(crop);
  if (!p) return fallback;
  return (
    <div className={`relative overflow-hidden bg-canvas ${className}`}>
      <img src={p.src} srcSet={p.srcSet} sizes={sizes} alt={alt} title={`${p.credit.author} · ${p.credit.licence} · Wikimedia Commons`} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
    </div>
  );
}
