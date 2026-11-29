const MAX_RAW_FILE_SIZE = 25 * 1024 * 1024;
export const MAX_FALLBACK_IMAGE_BYTES = 8 * 1024 * 1024;

function getConfiguredStorageHostname(): string | null {
  const raw = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_STORAGE_BASE_URL : undefined;
  if (!raw) return null;
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function shouldBypassImageOptimization(src?: string | null): boolean {
  if (!src) return true;
  if (src.startsWith('/')) return false;
  if (src.startsWith('blob:') || src.startsWith('data:')) return true;
  try {
    const parsed = new URL(src);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return true;
    }
    const hostname = parsed.hostname.toLowerCase();
    const configuredStorageHost = getConfiguredStorageHostname();
    if (configuredStorageHost && hostname === configuredStorageHost) {
      return true;
    }
    return (
      parsed.protocol !== 'https:' || parsed.port !== '' || hostname !== 'buscatunido.vercel.app'
    );
  } catch {
    return true;
  }
}

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/heic',
  'image/heif',
  'image/gif',
]);

export function validateImageFile(file: File): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: 'No se seleccionó ningún archivo.' };
  }

  const fileType = file.type.toLowerCase();
  if (fileType && !ALLOWED_TYPES.has(fileType)) {
    return {
      valid: false,
      error: 'Formato no compatible. Solo se permiten imágenes JPEG, PNG, WebP, AVIF, HEIC o GIF.',
    };
  }

  if (file.size > MAX_RAW_FILE_SIZE) {
    return {
      valid: false,
      error:
        'La imagen es demasiado pesada (máximo 25 MB). Por favor elige una imagen más pequeña.',
    };
  }

  return { valid: true };
}
