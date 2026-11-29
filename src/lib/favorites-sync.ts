import { type ApiResponse, isApiSuccess } from '@/lib/api-response';
import { cacheStore } from '@/lib/cache-store';
import type { FavoritePensionSummaryDto, PensionItem } from '@/lib/types';
import { favoritesService } from '@/services/favorites.service';

export const FAVORITES_LIST_CACHE_KEY = 'student:favorites:list';
export const FAVORITES_LIST_TTL_MS = 30_000;
export const FAVORITES_STORAGE_KEY = 'tunido_favs';
export const FAVORITES_UPDATED_EVENT = 'tunido_favs_updated';

let mutationEpoch = 0;
let activeMutationCount = 0;
const pendingMutations = new Set<Promise<unknown>>();

export function getFavoritesMutationEpoch(): number {
  return mutationEpoch;
}

export function hasActiveFavoriteMutations(): boolean {
  return activeMutationCount > 0;
}

export async function waitForPendingFavoriteMutations(): Promise<void> {
  while (pendingMutations.size > 0) {
    await Promise.allSettled(Array.from(pendingMutations));
  }
}

export function readStoredFavoriteIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function writeStoredFavoriteIds(ids: readonly string[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(ids));
    window.dispatchEvent(new CustomEvent(FAVORITES_UPDATED_EVENT, { detail: [...ids] }));
  } catch {}
}

export function clearStoredFavoriteIds(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(FAVORITES_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(FAVORITES_UPDATED_EVENT, { detail: [] }));
  } catch {}
}

export function toFavoritePensionSummary(pension: PensionItem): FavoritePensionSummaryDto {
  return {
    id: pension.id,
    slug: pension.slug,
    title: pension.title,
    city: pension.city,
    neighborhood: pension.neighborhood,
    baseMonthlyPrice: pension.baseMonthlyPrice,
    ratingAverage: pension.ratingAverage,
    ratingCount: pension.ratingCount,
    images: pension.images,
    verificationStatus: pension.verificationStatus,
  };
}

export function applyOptimisticFavoriteCache(
  pensionId: string,
  wasFav: boolean,
): FavoritePensionSummaryDto[] | undefined {
  const cached = cacheStore.get<FavoritePensionSummaryDto[]>(FAVORITES_LIST_CACHE_KEY);
  if (!cached) {
    return undefined;
  }

  const previous = cached.data;
  if (wasFav) {
    const next = previous.filter((item) => item.id !== pensionId);
    cacheStore.set<FavoritePensionSummaryDto[]>(FAVORITES_LIST_CACHE_KEY, next, false);
    return previous;
  }

  const detailCached = cacheStore.get<PensionItem>(`pension:detail:${pensionId}`);
  if (detailCached?.data && !previous.some((item) => item.id === pensionId)) {
    const next = [toFavoritePensionSummary(detailCached.data), ...previous];
    cacheStore.set<FavoritePensionSummaryDto[]>(FAVORITES_LIST_CACHE_KEY, next, false);
    return previous;
  }

  cacheStore.setValidating(FAVORITES_LIST_CACHE_KEY, true);
  return previous;
}

export function rollbackOptimisticFavoriteCache(
  pensionId: string,
  wasFav: boolean,
  previousList?: FavoritePensionSummaryDto[],
): void {
  const current = cacheStore.get<FavoritePensionSummaryDto[]>(FAVORITES_LIST_CACHE_KEY);
  if (!current) {
    return;
  }

  if (wasFav && previousList) {
    const restoredItem = previousList.find((item) => item.id === pensionId);
    if (restoredItem && !current.data.some((item) => item.id === pensionId)) {
      cacheStore.set<FavoritePensionSummaryDto[]>(
        FAVORITES_LIST_CACHE_KEY,
        [restoredItem, ...current.data],
        false,
      );
      return;
    }
  }

  if (!wasFav) {
    const cleaned = current.data.filter((item) => item.id !== pensionId);
    if (cleaned.length !== current.data.length) {
      cacheStore.set<FavoritePensionSummaryDto[]>(FAVORITES_LIST_CACHE_KEY, cleaned, false);
      return;
    }
  }

  cacheStore.setValidating(FAVORITES_LIST_CACHE_KEY, false);
}

export async function runTrackedFavoriteMutation(
  pensionId: string,
  wasFav: boolean,
): Promise<ApiResponse<{ isFavorite: boolean }>> {
  mutationEpoch += 1;
  activeMutationCount += 1;

  const mutationPromise = favoritesService.toggleFavorite(pensionId, wasFav);
  pendingMutations.add(mutationPromise);

  try {
    return await mutationPromise;
  } finally {
    pendingMutations.delete(mutationPromise);
    activeMutationCount = Math.max(0, activeMutationCount - 1);
    mutationEpoch += 1;
  }
}

export async function refreshFavoritesListCache(options?: {
  force?: boolean;
}): Promise<ApiResponse<FavoritePensionSummaryDto[]> | null> {
  await waitForPendingFavoriteMutations();

  const cached = cacheStore.get<FavoritePensionSummaryDto[]>(FAVORITES_LIST_CACHE_KEY);
  if (
    !options?.force &&
    cached &&
    !cached.isValidating &&
    !cacheStore.isStale(FAVORITES_LIST_CACHE_KEY, FAVORITES_LIST_TTL_MS)
  ) {
    return null;
  }

  const startEpoch = mutationEpoch;
  if (cached) {
    cacheStore.setValidating(FAVORITES_LIST_CACHE_KEY, true);
  }

  const res = await cacheStore.dedupePromise(FAVORITES_LIST_CACHE_KEY, () =>
    favoritesService.fetchStudentFavorites(),
  );

  if (startEpoch !== mutationEpoch || activeMutationCount > 0) {
    return refreshFavoritesListCache({ force: true });
  }

  if (isApiSuccess(res)) {
    const list = Array.isArray(res.data) ? res.data : [];
    cacheStore.set<FavoritePensionSummaryDto[]>(FAVORITES_LIST_CACHE_KEY, list, false);
  } else {
    cacheStore.setValidating(FAVORITES_LIST_CACHE_KEY, false);
  }

  return res;
}
