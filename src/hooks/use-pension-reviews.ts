'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { isApiSuccess } from '@/lib/api-response';
import type { components } from '@/lib/api-schema';
import { useAuth } from '@/lib/auth-context';
import { cacheStore } from '@/lib/cache-store';
import type { PensionReview, ReviewItemDto } from '@/lib/types';
import { type CreateReviewInput, createReviewSchema } from '@/lib/validations/reviews.schema';
import { type PaginationQuery, reviewsService } from '@/services/reviews.service';

export type ReviewSummary = components['schemas']['ReviewSummaryDto'];

type CachedReviewsPayload = {
  items: ReviewItemDto[];
  total: number;
  hasMore: boolean;
  summary?: ReviewSummary;
};

const REVIEWS_CACHE_TTL_MS = 30_000;

function useOptionalAuthUser() {
  try {
    const auth = useAuth();
    return auth.user;
  } catch {
    if (typeof window === 'undefined') return null;
    try {
      const savedUser = localStorage.getItem('tunido_user');
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  }
}

export function usePensionReviews(
  pensionId: string | null,
  fallbackRating?: { average?: number; count?: number },
  query?: PaginationQuery,
) {
  const user = useOptionalAuthUser();
  const queryKeyPart = query ? JSON.stringify(query) : 'default';
  const cacheKey = pensionId ? `reviews:${pensionId}:${user?.id ?? 'anon'}:${queryKeyPart}` : null;
  const cachedInitial = cacheKey ? cacheStore.get<CachedReviewsPayload>(cacheKey) : undefined;

  const [rawItems, setRawItems] = useState<ReviewItemDto[]>(() => cachedInitial?.data.items ?? []);
  const [total, setTotal] = useState<number>(() => cachedInitial?.data.total ?? 0);
  const [hasMore, setHasMore] = useState<boolean>(() => cachedInitial?.data.hasMore ?? false);
  const [summary, setSummary] = useState<ReviewSummary | undefined>(
    () => cachedInitial?.data.summary,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userVotes, setUserVotes] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!user) {
      setUserVotes({});
    }
  }, [user]);

  const applyPayload = useCallback((payload: CachedReviewsPayload) => {
    setRawItems(payload.items);
    setTotal(payload.total);
    setHasMore(payload.hasMore);
    setSummary(payload.summary);

    const voteMap: Record<string, boolean> = {};
    for (const item of payload.items) {
      if (item.userVoted) {
        voteMap[item.id] = true;
      }
    }
    setUserVotes(voteMap);
  }, []);

  const loadReviews = useCallback(
    async (force = false) => {
      if (!pensionId) {
        setRawItems([]);
        setSummary(undefined);
        setTotal(0);
        setHasMore(false);
        return;
      }

      const parsedQuery =
        queryKeyPart !== 'default' ? (JSON.parse(queryKeyPart) as PaginationQuery) : undefined;
      const key = `reviews:${pensionId}:${user?.id ?? 'anon'}:${queryKeyPart}`;
      const cached = cacheStore.get<CachedReviewsPayload>(key);
      if (!force && cached && !cacheStore.isStale(key, REVIEWS_CACHE_TTL_MS)) {
        applyPayload(cached.data);
        return;
      }

      if (!cached) {
        setIsLoading(true);
      }
      setError(null);
      try {
        const res = await cacheStore.dedupePromise(key, () =>
          reviewsService.fetchPensionReviews(pensionId, parsedQuery),
        );
        if (isApiSuccess(res)) {
          const payload: CachedReviewsPayload = {
            items: [...res.data.items],
            total: res.data.total ?? res.data.items.length,
            hasMore: Boolean(res.data.hasMore ?? res.data.pagination?.hasMore),
            summary: res.data.summary,
          };
          cacheStore.set(key, payload);
          applyPayload(payload);
        } else {
          setError(res.message);
        }
      } catch {
        setError('Error al cargar reseñas');
      } finally {
        setIsLoading(false);
      }
    },
    [pensionId, user?.id, queryKeyPart, applyPayload],
  );

  useEffect(() => {
    loadReviews(false);
  }, [loadReviews]);

  const reviews: PensionReview[] = useMemo(() => {
    return rawItems.map((r) => {
      const firstName = r.user?.firstName || r.author?.firstName || '';
      const lastName = r.user?.lastName || r.author?.lastName || '';

      const score = r.overallRating;

      const isVoted = r.id in userVotes ? Boolean(userVotes[r.id]) : Boolean(r.userVoted);

      return {
        ...r,
        id: r.id,
        pensionId: r.pensionId,
        userId: r.userId,
        overallRating: score,
        rating: score,
        cleanlinessRating: r.cleanlinessRating,
        landlordRating: r.landlordRating,
        quietnessRating: r.quietnessRating ?? r.locationRating,
        wifiRating: r.wifiRating,
        comment: r.comment,
        stayDurationCategory: r.stayDurationCategory ?? undefined,
        stayDuration: r.stayDuration,
        isVerifiedStay: r.isVerifiedStay,
        isResidentVerified: r.isResidentVerified,
        isAnonymous: r.isAnonymous,
        helpfulCount: r.helpfulCount ?? 0,
        userVoted: isVoted,
        images: r.images ?? [],
        createdAt: r.createdAt,
        user: {
          id: String(r.user?.id || r.userId),
          firstName,
          lastName,
          avatarUrl: r.user?.avatarUrl ?? undefined,
          university: r.user?.university
            ? {
                name: r.user.university.name,
                shortName: r.user.university.shortName ?? undefined,
              }
            : undefined,
        },
      };
    });
  }, [rawItems, userVotes]);

  const ratingStats = useMemo(() => {
    if (summary && summary.totalReviews > 0) {
      return {
        average: summary.averageRating > 0 ? summary.averageRating : (fallbackRating?.average ?? 0),
        count: summary.totalReviews,
      };
    }

    if (rawItems.length === 0) {
      return {
        average: fallbackRating?.average ?? 0,
        count: fallbackRating?.count ?? 0,
      };
    }
    const sum = rawItems.reduce((acc, review) => acc + review.overallRating, 0);
    const calculatedAvg = Math.round((sum / rawItems.length) * 10) / 10;
    return {
      average: calculatedAvg > 0 ? calculatedAvg : (fallbackRating?.average ?? 0),
      count:
        total > 0 ? total : rawItems.length > 0 ? rawItems.length : (fallbackRating?.count ?? 0),
    };
  }, [summary, rawItems, fallbackRating, total]);

  const publishReview = useCallback(
    async (
      input: CreateReviewInput,
    ): Promise<{ success: boolean; review?: ReviewItemDto; error?: string }> => {
      if (!pensionId) {
        return { success: false, error: 'ID de pensión no especificado' };
      }

      const parsed = createReviewSchema.safeParse(input);
      if (!parsed.success) {
        const errorMsg = parsed.error.issues[0]?.message || 'Datos de reseña inválidos';
        return { success: false, error: errorMsg };
      }

      try {
        const res = await reviewsService.createReview(pensionId, parsed.data);

        if (isApiSuccess(res)) {
          cacheStore.invalidate(new RegExp(`^reviews:${pensionId}:`));
          setRawItems((prev) => [res.data, ...prev]);
          setTotal((prev) => prev + 1);
          return { success: true, review: res.data };
        }

        return { success: false, error: res.message };
      } catch {
        return { success: false, error: 'Error al publicar la reseña' };
      }
    },
    [pensionId],
  );

  const voteReviewHelpful = useCallback(
    async (reviewId: string): Promise<boolean> => {
      const currentItem = rawItems.find((r) => r.id === reviewId);
      const previousVoted =
        reviewId in userVotes ? Boolean(userVotes[reviewId]) : Boolean(currentItem?.userVoted);
      const nextVoted = !previousVoted;
      const previousCount = currentItem?.helpfulCount ?? 0;
      const optimisticCount = Math.max(0, previousCount + (nextVoted ? 1 : -1));

      setUserVotes((prev) => ({ ...prev, [reviewId]: nextVoted }));
      setRawItems((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? {
                ...r,
                helpfulCount: optimisticCount,
                userVoted: nextVoted,
              }
            : r,
        ),
      );

      try {
        const res = await reviewsService.voteReviewHelpful(reviewId);
        if (!isApiSuccess(res)) {
          setUserVotes((prev) => ({ ...prev, [reviewId]: previousVoted }));
          setRawItems((prev) =>
            prev.map((r) =>
              r.id === reviewId
                ? {
                    ...r,
                    helpfulCount: previousCount,
                    userVoted: previousVoted,
                  }
                : r,
            ),
          );
          return false;
        }

        const serverCount = res.data.helpfulCount;
        const serverVoted = res.data.voted;
        setUserVotes((prev) => ({ ...prev, [reviewId]: serverVoted }));
        setRawItems((prev) =>
          prev.map((r) =>
            r.id === reviewId
              ? {
                  ...r,
                  helpfulCount: serverCount,
                  userVoted: serverVoted,
                }
              : r,
          ),
        );
        if (pensionId) {
          cacheStore.invalidate(new RegExp(`^reviews:${pensionId}:`));
        }
        return true;
      } catch {
        setUserVotes((prev) => ({ ...prev, [reviewId]: previousVoted }));
        setRawItems((prev) =>
          prev.map((r) =>
            r.id === reviewId
              ? {
                  ...r,
                  helpfulCount: previousCount,
                  userVoted: previousVoted,
                }
              : r,
          ),
        );
        return false;
      }
    },
    [userVotes, rawItems, pensionId],
  );

  const refetch = useCallback(() => loadReviews(true), [loadReviews]);

  return {
    reviews,
    rawItems,
    summary,
    total,
    hasMore,
    ratingStats,
    isLoading,
    error,
    userVotes,
    publishReview,
    voteHelpful: voteReviewHelpful,
    voteReviewHelpful,
    refetch,
    refreshReviews: refetch,
  };
}
