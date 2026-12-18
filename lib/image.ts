import { DomainError } from '@/lib/domain/errors';

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new DomainError('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new DomainError('Gambar tidak dapat dibaca.'));
    img.src = src;
  });
}

/**
 * Validasi dan kompresi gambar unggahan (bukti bayar, QRIS, produk, banner)
 * menjadi data URL JPEG. Sisi terpanjang maks 1280 px, kualitas 0,8, target
 * ukuran <= 500 KB.
 */
export async function compressImageFile(
  file: File,
  options: { maxDim?: number; quality?: number } = {},
): Promise<string> {
  const maxDim = options.maxDim ?? 1280;
  const quality = options.quality ?? 0.8;

  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new DomainError(
      'File harus berupa gambar JPG, PNG, atau WebP.',
    );
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new DomainError('Ukuran gambar maksimum 2 MB sebelum kompresi.');
  }

  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new DomainError('Browser tidak mendukung pemrosesan gambar.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let result = canvas.toDataURL('image/jpeg', quality);
  let currentQuality = quality;
  while (result.length > 700_000 && currentQuality > 0.4) {
    currentQuality -= 0.1;
    result = canvas.toDataURL('image/jpeg', currentQuality);
  }
  return result;
}

export function isImageDataUrl(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith('data:image/');
}
