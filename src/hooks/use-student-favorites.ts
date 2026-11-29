'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { isApiSuccess } from '@/lib/api-response';
import { cacheStore } from '@/lib/cache-store';
import {
  applyOptimisticFavoriteCache,
  FAVORITES_LIST_CACHE_KEY,
  FAVORITES_LIST_TTL_MS,
  FAVORITES_UPDATED_EVENT,
  readStoredFavoriteIds,
  refreshFavoritesListCache,
  rollbackOptimisticFavoriteCache,
  runTrackedFavoriteMutation,
  writeStoredFavoriteIds,
} from '@/lib/favorites-sync';
import type { FavoritePensionSummaryDto } from '@/lib/types';

function areStringArraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function useStudentFavorites(initialFavorites?: string[]) {
  const initialCached =
    typeof window !== 'undefined'
      ? cacheStore.get<FavoritePensionSummaryDto[]>(FAVORITES_LIST_CACHE_KEY)
      : undefined;

  const [favorites, setFavorites] = useState<string[]>(() =>
    initialFavorites && initialFavorites.length > 0 ? [...initialFavorites] : [],
  );
  const [favoritePensions, setFavoritePensions] = useState<FavoritePensionSummaryDto[]>(
    () => initialCached?.data ?? [],
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    () => !initialCached || Boolean(initialCached.isValidating),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isMountedRef = useRef<boolean>(true);
  const favoritesRef = useRef<string[]>(favorites);
  favoritesRef.current = favorites;
  const favoritePensionsRef = useRef<FavoritePensionSummaryDto[]>(favoritePensions);
  favoritePensionsRef.current = favoritePensions;
  const hasExternalFavorites = initialFavorites !== undefined;
  const prevInitialIdsRef = useRef<Set<string>>(new Set(initialFavorites ?? []));

  const loadFavorites = useCallback(
    async (force = false) => {
      const cached = cacheStore.get<FavoritePensionSummaryDto[]>(FAVORITES_LIST_CACHE_KEY);
      if (
        !force &&
        cached &&
        !cached.isValidating &&
        !cacheStore.isStale(FAVORITES_LIST_CACHE_KEY, FAVORITES_LIST_TTL_MS)
      ) {
        setFavoritePensions(cached.data);
        if (!hasExternalFavorites) {
          const cachedIds = cached.data.map((p) => p.id);
          setFavorites((prev) => (areStringArraysEqual(prev, cachedIds) ? prev : cachedIds));
        }
        setIsLoading(false);
        return;
      }

      if (!cached) {
        setIsLoading(true);
      }
      setErrorMessage(null);
      try {
        const res = await refreshFavoritesListCache({ force });
        if (!isMountedRef.current || res === null) return;
        if (isApiSuccess(res)) {
          const list = Array.isArray(res.data) ? res.data : [];
          setFavoritePensions(list);
          if (!hasExternalFavorites) {
            const ids = list.map((p) => p.id);
            setFavorites(ids);
            writeStoredFavoriteIds(ids);
          }
        } else {
          setErrorMessage('No se pudo cargar la lista de favoritos.');
        }
      } catch {
        if (isMountedRef.current) {
          setErrorMessage('No se pudo cargar la lista de favoritos.');
        }
      } finally {
        if (isMountedRef.current) {
          const latest = cacheStore.get<FavoritePensionSummaryDto[]>(FAVORITES_LIST_CACHE_KEY);
          setIsLoading(Boolean(latest?.isValidating));
        }
      }
    },
    [hasExternalFavorites],
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (initialFavorites === undefined) {
      const stored = readStoredFavoriteIds();
      if (stored.length > 0) {
        setFavorites((prev) => (prev.length === 0 ? stored : prev));
      }
      return;
    }

    setFavorites((prev) =>
      areStringArraysEqual(prev, initialFavorites) ? prev : [...initialFavorites],
    );

    const addedNewId = initialFavorites.some(
      (id) =>
        !prevInitialIdsRef.current.has(id) &&
        !favoritePensionsRef.current.some((pension) => pension.id === id),
    );
    prevInitialIdsRef.current = new Set(initialFavorites);

    if (addedNewId) {
      const latest = cacheStore.get<FavoritePensionSummaryDto[]>(FAVORITES_LIST_CACHE_KEY);
      if (!latest?.isValidating) {
        void loadFavorites(true);
      }
    }
  }, [initialFavorites, loadFavorites]);

  useEffect(() => {
    const unsubscribe = cacheStore.subscribe(FAVORITES_LIST_CACHE_KEY, () => {
      const entry = cacheStore.get<FavoritePensionSummaryDto[]>(FAVORITES_LIST_CACHE_KEY);
      if (!entry) {
        setFavoritePensions([]);
        setIsLoading(true);
        return;
      }
      setFavoritePensions(entry.data);
      setIsLoading(Boolean(entry.isValidating));
    });

    const handleFavsUpdated = (e: Event) => {
      if (hasExternalFavorites) return;
      const customEvent = e as CustomEvent<string[]>;
      if (Array.isArray(customEvent.detail)) {
        const nextIds = customEvent.detail;
        setFavorites((prev) => (areStringArraysEqual(prev, nextIds) ? prev : nextIds));
      }
    };

    window.addEventListener(FAVORITES_UPDATED_EVENT, handleFavsUpdated);
    return () => {
      unsubscribe();
      window.removeEventListener(FAVORITES_UPDATED_EVENT, handleFavsUpdated);
    };
  }, [hasExternalFavorites]);

  useEffect(() => {
    void loadFavorites(false);
  }, [loadFavorites]);

  const isFavorite = useCallback((id: string) => favorites.includes(id), [favorites]);

  const toggleFavorite = useCallback(async (pensionId: string): Promise<boolean> => {
    const currentFavorites = favoritesRef.current;
    const wasFav = currentFavorites.includes(pensionId);
    const previousPensions = [...favoritePensionsRef.current];

    const optimisticFavorites = wasFav
      ? currentFavorites.filter((id) => id !== pensionId)
      : [...currentFavorites, pensionId];

    favoritesRef.current = optimisticFavorites;
    setFavorites(optimisticFavorites);
    if (wasFav) {
      setFavoritePensions(previousPensions.filter((p) => p.id !== pensionId));
    }
    const previousCachedList = applyOptimisticFavoriteCache(pensionId, wasFav);
    setErrorMessage(null);

    const revert = () => {
      setFavorites((prev) => {
        const reverted = wasFav
          ? prev.includes(pensionId)
            ? prev
            : [...prev, pensionId]
          : prev.filter((id) => id !== pensionId);
        favoritesRef.current = reverted;
        return reverted;
      });
      setFavoritePensions(previousPensions);
      rollbackOptimisticFavoriteCache(pensionId, wasFav, previousCachedList);
      setErrorMessage('No se pudo actualizar tu lista de favoritos. Reintentando...');
    };

    try {
      const res = await runTrackedFavoriteMutation(pensionId, wasFav);
      if (!isApiSuccess(res)) {
        revert();
        return wasFav;
      }
      writeStoredFavoriteIds(favoritesRef.current);
      if (wasFav) {
        cacheStore.setValidating(FAVORITES_LIST_CACHE_KEY, false);
      } else {
        cacheStore.invalidate(FAVORITES_LIST_CACHE_KEY);
      }
      return res.data.isFavorite;
    } catch {
      revert();
      return wasFav;
    }
  }, []);

  const clearError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  return {
    favorites,
    favoritePensions,
    isFavorite,
    toggleFavorite,
    isLoading,
    errorMessage,
    clearError,
    refreshFavorites: loadFavorites,
  };
}
