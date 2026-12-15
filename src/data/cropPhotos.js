// A true photo of each crop (Wikimedia Commons, free licences; credits in media/crop_photos.json, written by
// `npm run photos:crops`). Every crop picture in the app goes through here, so a crop is never shown as a person, a
// landscape of something else, or an emoji when a photo exists. A crop with no photo returns null.
import CREDITS from './media/crop_photos.json' with { type: 'json' };

const ALIAS = {
  boro: 'rice', aman: 'rice', aus: 'rice', paddy: 'rice', rice: 'rice', dhan: 'rice',
  wheat: 'wheat', tomato: 'tomato', lentil: 'lentil', masoor: 'lentil', mustard: 'mustard', mungbean: 'mungbean', mung: 'mungbean',
  sesame: 'sesame', jute: 'jute', maize: 'maize', corn: 'maize', potato: 'potato', onion: 'onion',
  brinjal: 'brinjal', eggplant: 'brinjal', chilli: 'chilli', chili: 'chilli',
};

export const cropPhotoKey = (cropId) => {
  const k = String(cropId ?? '').toLowerCase().trim();
  if (ALIAS[k]) return ALIAS[k];
  const hit = Object.keys(ALIAS).find((a) => k.includes(a));
  return hit ? ALIAS[hit] : null;
};

const base = () => (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';

// { src, srcSet, credit: { author, licence, page } } or null.
export function cropPhotoFor(cropId) {
  const key = cropPhotoKey(cropId);
  const c = key && CREDITS.photos[key];
  if (!c) return null;
  const b = base();
  return {
    key,
    src: `${b}crops/${key}-960.webp`,
    srcSet: `${b}crops/${key}-480.webp 480w, ${b}crops/${key}-960.webp 960w`,
    credit: { author: c.author, licence: c.licence, page: c.page },
  };
}
