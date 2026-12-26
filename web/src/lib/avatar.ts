export async function downscaleAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const scale = Math.max(160 / bitmap.width, 160 / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (160 - w) / 2, (160 - h) / 2, w, h);
  let quality = 0.84;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > 120_000 && quality > 0.4) {
    quality -= 0.08;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  const bytes = Math.floor(((dataUrl.split(',')[1] ?? '').length * 3) / 4);
  if (bytes > 100 * 1024) throw new Error('Photo is still too large after downscaling');
  return dataUrl;
}
