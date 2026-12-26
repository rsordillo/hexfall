export const AVATAR_PHOTO_SIZE = 512;
export const AVATAR_PHOTO_QUALITY = 0.84;
export const AVATAR_PHOTO_MIN_QUALITY = 0.72;
export const AVATAR_PHOTO_TARGET_BYTES = 120 * 1024;
export const AVATAR_PHOTO_MAX_BYTES = 160 * 1024;

function dataUrlBytes(dataUrl: string): number {
  return Math.floor(((dataUrl.split(',')[1] ?? '').length * 3) / 4);
}

export async function downscaleAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_PHOTO_SIZE;
  canvas.height = AVATAR_PHOTO_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const scale = Math.max(AVATAR_PHOTO_SIZE / bitmap.width, AVATAR_PHOTO_SIZE / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (AVATAR_PHOTO_SIZE - w) / 2, (AVATAR_PHOTO_SIZE - h) / 2, w, h);
  bitmap.close();

  let quality = AVATAR_PHOTO_QUALITY;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrlBytes(dataUrl) > AVATAR_PHOTO_TARGET_BYTES && quality > AVATAR_PHOTO_MIN_QUALITY) {
    quality = Math.max(AVATAR_PHOTO_MIN_QUALITY, quality - 0.04);
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  if (dataUrlBytes(dataUrl) > AVATAR_PHOTO_MAX_BYTES) {
    throw new Error('Photo is still too large after downscaling');
  }
  return dataUrl;
}
