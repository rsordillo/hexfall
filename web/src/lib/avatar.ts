export const AVATAR_PHOTO_SIZE = 128;
export const AVATAR_PHOTO_QUALITY = 0.62;

export async function downscaleAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_PHOTO_SIZE;
  canvas.height = AVATAR_PHOTO_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const scale = Math.max(AVATAR_PHOTO_SIZE / bitmap.width, AVATAR_PHOTO_SIZE / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (AVATAR_PHOTO_SIZE - w) / 2, (AVATAR_PHOTO_SIZE - h) / 2, w, h);
  bitmap.close();
  const dataUrl = canvas.toDataURL('image/jpeg', AVATAR_PHOTO_QUALITY);
  const bytes = Math.floor(((dataUrl.split(',')[1] ?? '').length * 3) / 4);
  if (bytes > 100 * 1024) throw new Error('Photo is still too large after downscaling');
  return dataUrl;
}
