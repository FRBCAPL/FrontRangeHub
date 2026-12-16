import { supabase } from '@shared/config/supabase.js';
import { vegasPhotoStoragePath } from '../data/usaplVegasPhotos.js';

const BUCKET = 'usapl-public';
const MAX_EDGE = 1600;

function prepareVegasPhoto(file) {
  return new Promise((resolve, reject) => {
    const localUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(localUrl);
        if (!blob) reject(new Error('Could not prepare that picture.'));
        else resolve(blob);
      }, 'image/jpeg', 0.82);
    };
    image.onerror = () => {
      URL.revokeObjectURL(localUrl);
      reject(new Error('Use a JPEG, PNG, or WebP picture.'));
    };
    image.src = localUrl;
  });
}

export async function uploadVegasWinnerPhoto(file, year) {
  const blob = await prepareVegasPhoto(file);
  const path = `vegas-cup/${year}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: 'image/jpeg',
    cacheControl: '3600',
    upsert: false,
  });
  if (error) {
    const missing = /bucket|not found/i.test(error.message || '');
    throw new Error(missing
      ? 'The picture folder is not ready. Run the Vegas Cup page SQL, then try again.'
      : (error.message || 'Could not upload that picture.'));
  }
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error('Could not upload that picture.');
  return data.publicUrl;
}

export async function deleteVegasWinnerPhoto(url) {
  const path = vegasPhotoStoragePath(url);
  if (!path) return;
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) throw error;
}
