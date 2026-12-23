// Sample photos for trying the Crop Doctor: real field photos (scripts/photos/crop_samples.mjs), rice from Gazipur, the rest
// from iNaturalist, credited on /credits. `name` is what the source calls the problem, shown so a person can compare it with
// the doctor's answer; it is never given to a model. No phone model learned from these photos.
import SAMPLES from './media/crop_samples.json' with { type: 'json' };

export const CROP_SAMPLES = Object.entries(SAMPLES.photos).map(([id, p]) => ({
  id, crop: p.crop, name: { bn: p.bn, en: p.en }, place: p.place ?? null, credit: `${p.author}, ${p.licence}`, page: p.page, file: `samples/${id}.webp`,
}));
