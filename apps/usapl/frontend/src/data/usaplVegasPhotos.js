/** Public pictures of the teams going to Vegas. */
export const USAPL_VEGAS_PHOTO_LIMIT = 6;

function cleanCaption(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function normalizeVegasPhotos(value) {
  const list = Array.isArray(value) ? value : [];
  const photos = [];
  for (const item of list) {
    if (photos.length >= USAPL_VEGAS_PHOTO_LIMIT) break;
    const url = String(item?.url || '').trim();
    if (!/^https?:\/\//i.test(url)) continue;
    photos.push({ url, caption: cleanCaption(item?.caption) });
  }
  return photos;
}

/** Storage path for a picture this page uploaded. Other URLs are left alone. */
export function vegasPhotoStoragePath(url) {
  const marker = '/usapl-public/';
  const index = String(url || '').indexOf(marker);
  if (index < 0) return '';
  let path = '';
  try {
    path = decodeURIComponent(String(url).slice(index + marker.length).split('?')[0]);
  } catch {
    return '';
  }
  if (!path.startsWith('vegas-cup/') || path.includes('..')) return '';
  return path;
}
