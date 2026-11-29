'use client';

import { Award, Building2, MapPin, ShieldCheck, Star } from 'lucide-react';
import { m } from 'motion/react';
import Image from 'next/image';
import { memo, useCallback } from 'react';
import { PensionCompareButton } from '@/components/pensions/pension-compare-button';
import { HeartIcon } from '@/components/ui/heart';
import { useAnimatedIconTrigger } from '@/hooks/use-animated-icon';
import { shouldBypassImageOptimization } from '@/lib/image-utils';
import { prefetchPensionDetail } from '@/lib/student-prefetch';
import type { PensionItem } from '@/lib/types';

type PensionCardProps = {
  pension: PensionItem;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onSelectPension: (pension: PensionItem) => void;
};

function areEqual(prev: PensionCardProps, next: PensionCardProps): boolean {
  return (
    prev.pension.id === next.pension.id &&
    prev.isFavorite === next.isFavorite &&
    prev.pension.ratingAverage === next.pension.ratingAverage &&
    prev.pension.baseMonthlyPrice === next.pension.baseMonthlyPrice &&
    prev.pension.reviewsCount === next.pension.reviewsCount &&
    prev.pension.reliability === next.pension.reliability &&
    prev.pension.images?.[0]?.thumbnailUrl === next.pension.images?.[0]?.thumbnailUrl &&
    prev.pension.images?.[0]?.url === next.pension.images?.[0]?.url
  );
}

function PensionCardComponent({
  pension,
  isFavorite,
  onToggleFavorite,
  onSelectPension,
}: PensionCardProps) {
  const isHighRelevance = (pension.relevanceScore ?? 0) >= 75;
  const reviewsCount = pension.reviewsCount ?? pension.ratingCount ?? 0;
  const isLowReliability = pension.reliability === 'low' || (reviewsCount > 0 && reviewsCount < 5);
  const titleId = `pension-title-${pension.id}`;
  const coverImage = pension.images?.[0];
  const coverSrc = coverImage?.thumbnailUrl || coverImage?.url;
  const {
    iconRef: heartIconRef,
    start: startHeartAnimation,
    triggerProps: heartTriggerProps,
  } = useAnimatedIconTrigger();

  const handlePrefetch = useCallback(() => {
    void prefetchPensionDetail(pension.id);
  }, [pension.id]);

  return (
    <m.article
      aria-labelledby={titleId}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.2 }}
      className="group relative flex flex-col text-left"
    >
      <button
        type="button"
        onMouseEnter={handlePrefetch}
        onFocus={handlePrefetch}
        onPointerDown={handlePrefetch}
        onClick={() => onSelectPension(pension)}
        className="w-full flex flex-col text-left cursor-pointer focus:outline-none"
        aria-label={`Ver detalles de ${pension.title}`}
      >
        <m.span
          layoutId={`pension-hero-${pension.id}`}
          className="relative block w-full aspect-[16/10] overflow-hidden rounded-2xl bg-muted shadow-sm group-hover:shadow-md transition-shadow duration-300 flex items-center justify-center"
        >
          {coverSrc ? (
            <Image
              src={coverSrc}
              alt={pension.title}
              fill
              unoptimized={shouldBypassImageOptimization(coverSrc)}
              sizes="(max-width: 640px) 100vw, 480px"
              className="object-cover transition duration-300 group-hover:scale-105"
            />
          ) : (
            <Building2 className="h-10 w-10 text-muted-foreground/30" />
          )}
          <span className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />

          <span className="absolute bottom-3 left-3 flex flex-wrap gap-1.5">
            {(pension.verificationStatus === 'OFFICIALLY_VERIFIED' ||
              pension.verificationStatus === 'COMMUNITY_VERIFIED') && (
              <span className="flex items-center gap-1 rounded-full bg-sage/90 px-2.5 py-0.5 text-xs font-semibold text-white dark:text-zinc-950 shadow-sm leading-none">
                <ShieldCheck className="h-3 w-3" />
                Verificada
              </span>
            )}
            {isHighRelevance && (
              <span className="flex items-center gap-1 rounded-full bg-primary/90 px-2.5 py-0.5 text-xs font-semibold text-primary-foreground shadow-sm leading-none">
                <Award className="h-3 w-3" />
                Recomendada
              </span>
            )}
          </span>
        </m.span>
      </button>

      <div className="mt-2.5 flex flex-col gap-1 w-full">
        <div className="flex items-start justify-between gap-2">
          <h3
            id={titleId}
            className="text-base font-semibold text-foreground leading-snug line-clamp-2 text-balance group-hover:text-primary transition"
          >
            <button
              type="button"
              onMouseEnter={handlePrefetch}
              onFocus={handlePrefetch}
              onClick={() => onSelectPension(pension)}
              className="text-left font-semibold text-foreground group-hover:text-primary transition cursor-pointer focus:outline-none"
            >
              {pension.title}
            </button>
          </h3>
          <div
            className={`flex items-center gap-1 text-sm font-semibold text-foreground shrink-0 ${
              isLowReliability ? 'opacity-75' : ''
            }`}
            title={isLowReliability ? 'Calificación basada en pocas reseñas' : undefined}
          >
            {pension.ratingAverage > 0 ? (
              <>
                <Star className="h-4 w-4 fill-warning text-warning" />
                <span className="tabular-nums">{pension.ratingAverage.toFixed(1)}</span>
                {reviewsCount > 0 && (
                  <span className="text-[11px] font-normal text-muted-foreground tabular-nums">
                    ({reviewsCount})
                  </span>
                )}
              </>
            ) : (
              <>
                <Star className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs text-muted-foreground font-normal">Sin reseñas</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onMouseEnter={handlePrefetch}
          onFocus={handlePrefetch}
          onClick={() => onSelectPension(pension)}
          className="flex flex-col gap-1 text-left cursor-pointer focus:outline-none"
        >
          <span className="flex items-center gap-1 text-xs text-muted-foreground line-clamp-1">
            <MapPin className="h-3 w-3 shrink-0 text-muted-foreground" />
            <span>
              {pension.neighborhood}, {pension.city}
              {pension.distanceKm !== undefined && (
                <>
                  {' '}
                  • a <span className="tabular-nums">{pension.distanceKm}</span> km
                </>
              )}
              {Boolean(pension._count?.rooms || pension.rooms?.length) && (
                <>
                  {' '}
                  • {pension._count?.rooms ?? pension.rooms?.length}{' '}
                  {(pension._count?.rooms ?? pension.rooms?.length) === 1 ? 'hab.' : 'habs.'}
                </>
              )}
            </span>
          </span>

          <span className="mt-2 pt-1 flex items-baseline gap-1">
            <span className="text-lg font-black text-foreground tabular-nums">
              ${pension.baseMonthlyPrice.toLocaleString('es-CL')} CLP
            </span>
            <span className="text-xs font-medium text-muted-foreground">/ mes</span>
          </span>
        </button>
      </div>

      <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
        <PensionCompareButton pension={pension} variant="icon" size="lg" />
        <m.button
          type="button"
          whileTap={{ scale: 0.75 }}
          whileHover={{ scale: 1.08 }}
          transition={{ type: 'spring', stiffness: 500, damping: 25 }}
          {...heartTriggerProps}
          onClick={(e) => {
            e.stopPropagation();
            startHeartAnimation();
            onToggleFavorite(pension.id);
          }}
          className="flex size-12 items-center justify-center rounded-full bg-background/70 text-foreground backdrop-blur-md hover:text-primary transition-colors shadow-sm border border-border/40 cursor-pointer origin-center md:size-11"
          aria-label={isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'}
        >
          <m.span
            animate={isFavorite ? { scale: [1, 1.25, 1] } : { scale: 1 }}
            transition={{ duration: 0.25 }}
            className="inline-flex items-center justify-center"
          >
            <HeartIcon
              ref={heartIconRef}
              size={20}
              className={isFavorite ? '[&_svg]:fill-primary text-primary' : ''}
            />
          </m.span>
        </m.button>
      </div>
    </m.article>
  );
}

export const PensionCard = memo(PensionCardComponent, areEqual);
