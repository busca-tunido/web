import { apiFetch, wrapApiResponse } from '@/lib/api-fetch';
import {
  type ApiError,
  type ApiResponse,
  createError,
  createSuccess,
  isApiSuccess,
} from '@/lib/api-response';
import type { components } from '@/lib/api-schema';
import { type ProcessedImageReady, processImageLocally } from '@/lib/image-processor';
import { MAX_FALLBACK_IMAGE_BYTES, validateImageFile } from '@/lib/image-utils';
import type { UploadImageResult } from '@/lib/types';

type PresignUploadResponse = components['schemas']['PresignUploadResponseDto'];

export type UploadSingleOptions = {
  readonly signal?: AbortSignal;
};

export type UploadMultipleOptions = {
  readonly concurrency?: number;
  readonly onProgress?: (completed: number, total: number) => void;
  readonly signal?: AbortSignal;
};

const DEFAULT_UPLOAD_CONCURRENCY = 3;

function isAuthErrorStatus(statusCode: number): boolean {
  return statusCode === 401 || statusCode === 403;
}

function buildFallbackFile(originalFile: File, compressedWebp?: Blob): File {
  if (!compressedWebp) {
    return originalFile;
  }
  const baseName = originalFile.name.replace(/\.[^/.]+$/, '') || 'upload';
  return new File([compressedWebp], `${baseName}.webp`, { type: 'image/webp' });
}

async function uploadViaServerFallback(
  originalFile: File,
  compressedWebp?: Blob,
  signal?: AbortSignal,
): Promise<ApiResponse<UploadImageResult>> {
  const fileToUpload = buildFallbackFile(originalFile, compressedWebp);
  if (fileToUpload.size > MAX_FALLBACK_IMAGE_BYTES) {
    return createError(
      'El archivo supera el tamaño máximo permitido de 8 MB.',
      413,
      'VALIDATION_ERROR',
    );
  }

  const formData = new FormData();
  formData.append('file', fileToUpload);

  const result = await apiFetch.POST('/uploads/images', {
    body: formData as unknown as { file: string },
    bodySerializer(body) {
      return body as unknown as FormData;
    },
    signal,
  });

  return wrapApiResponse<UploadImageResult>(result, 'Error al subir imagen');
}

async function tryPresignedDirectUpload(
  processed: ProcessedImageReady,
  signal?: AbortSignal,
): Promise<
  | { readonly outcome: 'success'; readonly response: ApiResponse<UploadImageResult> }
  | { readonly outcome: 'auth-error'; readonly response: ApiError }
  | { readonly outcome: 'fallback' }
> {
  let presignRes: ApiResponse<PresignUploadResponse>;
  try {
    const presignRaw = await apiFetch.POST('/uploads/presign', {
      body: {
        contentType: 'image/webp',
        primarySizeBytes: processed.primarySizeBytes,
        thumbnailSizeBytes: processed.thumbnailSizeBytes,
        width: processed.width,
        height: processed.height,
      },
      signal,
    });
    presignRes = wrapApiResponse<PresignUploadResponse>(
      presignRaw,
      'No fue posible generar la URL de subida',
    );
  } catch {
    return { outcome: 'fallback' };
  }

  if (!isApiSuccess(presignRes)) {
    if (isAuthErrorStatus(presignRes.statusCode)) {
      return { outcome: 'auth-error', response: presignRes };
    }
    return { outcome: 'fallback' };
  }

  const presign = presignRes.data;

  try {
    const [primaryPut, thumbnailPut] = await Promise.all([
      fetch(presign.primary.uploadUrl, {
        method: 'PUT',
        headers: presign.primary.headers,
        body: processed.primary,
        signal,
      }),
      fetch(presign.thumbnail.uploadUrl, {
        method: 'PUT',
        headers: presign.thumbnail.headers,
        body: processed.thumbnail,
        signal,
      }),
    ]);

    if (!primaryPut.ok || !thumbnailPut.ok) {
      return { outcome: 'fallback' };
    }
  } catch {
    return { outcome: 'fallback' };
  }

  let verifyRes: ApiResponse<UploadImageResult>;
  try {
    const verifyRaw = await apiFetch.POST('/uploads/verify', {
      body: {
        fileId: presign.fileId,
        width: processed.width,
        height: processed.height,
        size: processed.primarySizeBytes,
      },
      signal,
    });
    verifyRes = wrapApiResponse<UploadImageResult>(
      verifyRaw,
      'No fue posible verificar la imagen subida',
    );
  } catch {
    return { outcome: 'fallback' };
  }

  if (!isApiSuccess(verifyRes)) {
    if (isAuthErrorStatus(verifyRes.statusCode)) {
      return { outcome: 'auth-error', response: verifyRes };
    }
    return { outcome: 'fallback' };
  }

  return { outcome: 'success', response: verifyRes };
}

export async function uploadSingleImage(
  file: File,
  options?: UploadSingleOptions,
): Promise<ApiResponse<UploadImageResult>> {
  const validation = validateImageFile(file);
  if (!validation.valid) {
    return createError(validation.error ?? 'Archivo de imagen no válido.', 400, 'VALIDATION_ERROR');
  }

  const processed = await processImageLocally(file, { signal: options?.signal });

  if (processed.status === 'ready') {
    const directAttempt = await tryPresignedDirectUpload(processed, options?.signal);

    if (directAttempt.outcome === 'success') {
      return directAttempt.response;
    }

    if (directAttempt.outcome === 'auth-error') {
      return directAttempt.response;
    }

    return uploadViaServerFallback(file, processed.primary, options?.signal);
  }

  return uploadViaServerFallback(file, undefined, options?.signal);
}

export async function uploadMultipleFiles(
  files: File[],
  options?: UploadMultipleOptions,
): Promise<ApiResponse<{ urls: string[] }>> {
  if (files.length === 0) {
    return createSuccess<{ urls: string[] }>({ urls: [] });
  }

  const total = files.length;
  const concurrency = Math.max(
    1,
    Math.min(options?.concurrency ?? DEFAULT_UPLOAD_CONCURRENCY, total),
  );

  const results: Array<ApiResponse<UploadImageResult> | undefined> = new Array(total);
  let nextIndex = 0;
  let completed = 0;

  async function runWorker(): Promise<void> {
    while (true) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      if (currentIndex >= total) {
        return;
      }

      const file = files[currentIndex];
      const res = await uploadSingleImage(file, { signal: options?.signal });
      results[currentIndex] = res;
      completed += 1;
      options?.onProgress?.(completed, total);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => runWorker()));

  const urls: string[] = [];
  for (const res of results) {
    if (!res) {
      return createError('Error inesperado al subir las imágenes.', 500, 'UNKNOWN_ERROR');
    }
    if (!isApiSuccess(res)) {
      return res;
    }
    if (res.data.url) {
      urls.push(res.data.url);
    }
  }

  return createSuccess<{ urls: string[] }>({ urls });
}

export async function uploadImages(
  formData: FormData,
  options?: UploadMultipleOptions,
): Promise<ApiResponse<{ urls: string[] }>> {
  const files: File[] = [];

  for (const value of formData.values()) {
    if (typeof value !== 'string') {
      files.push(value);
    }
  }

  if (files.length > 0) {
    return uploadMultipleFiles(files, options);
  }

  const result = await apiFetch.POST('/uploads/images', {
    body: formData as unknown as { file: string },
    bodySerializer(body) {
      return body as unknown as FormData;
    },
    signal: options?.signal,
  });
  const res = wrapApiResponse<UploadImageResult>(result, 'Error al subir imagen');
  if (isApiSuccess(res)) {
    return createSuccess<{ urls: string[] }>({ urls: [res.data.url] }, res.statusCode);
  }
  return res;
}

export const uploadsService = {
  uploadImages,
  uploadSingleImage,
  uploadMultipleFiles,
};
