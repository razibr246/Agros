// Shrink a photo in the browser to a small JPEG (longest side 900 px, then 640, then 480) so it fits a post (under
// 150 000 characters as a data URL). Nothing is uploaded anywhere by this function. Used by the Bazar and Sell my crop.
export async function shrinkPhoto(file) {
  const img = await createImageBitmap(file);
  for (const side of [900, 640, 480]) {
    const k = Math.min(1, side / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.78, 0.66, 0.55, 0.45]) { const d = c.toDataURL('image/jpeg', q); if (d.length < 150000) return d; }
  }
  throw new Error('photo too large');
}
