'use client';

import { BedDouble, Building2, Home, Star, User } from 'lucide-react';
import { m } from 'motion/react';
import { type LandlordTab, useLandlord } from '@/contexts/landlord-context';
import { useAuth } from '@/lib/auth-context';
import { preloadLandlordTab } from '@/lib/landlord-prefetch';
import { cn } from '@/lib/utils';

export type LandlordNavTab = LandlordTab;

export type LandlordBottomNavProps = {
  activeTab: LandlordTab;
  onTabChange: (tab: LandlordTab) => void;
  pendingProposalsCount?: number;
  totalRooms?: number;
  reviewsCount?: number;
  pensionsCount?: number;
  className?: string;
};

type LandlordNavItem = {
  id: LandlordTab;
  label: string;
  icon: typeof BedDouble;
  badge?: number;
};

export function LandlordBottomNav({
  activeTab,
  onTabChange,
  pendingProposalsCount: propPendingProposalsCount,
  totalRooms: propTotalRooms,
  reviewsCount: propReviewsCount,
  pensionsCount: propPensionsCount,
  className,
}: LandlordBottomNavProps) {
  const landlordContext = useLandlord();
  const { user } = useAuth();
  const selectedPension = landlordContext.selectedPension;
  const pensions = landlordContext.pensions;

  const totalRooms = propTotalRooms ?? selectedPension?.rooms?.length ?? 0;
  const reviewsCount = propReviewsCount ?? selectedPension?.reviewsCount ?? 0;
  const pensionsCount = propPensionsCount ?? pensions.length;
  const pendingCount = propPendingProposalsCount ?? landlordContext.pendingProposalsCount;

  const handlePreloadTab = (tab: LandlordTab) => {
    preloadLandlordTab(tab, {
      pensionId: selectedPension?.id,
      userId: user?.id,
    });
  };

  const navItems: readonly LandlordNavItem[] = [
    {
      id: 'pension',
      label: 'Pensión',
      icon: Home,
      badge: pendingCount > 0 ? pendingCount : undefined,
    },
    {
      id: 'rooms',
      label: 'Piezas',
      icon: BedDouble,
      badge: totalRooms,
    },
    {
      id: 'pensions',
      label: 'Locales',
      icon: Building2,
      badge: pensionsCount,
    },
    {
      id: 'reviews',
      label: 'Reseñas',
      icon: Star,
      badge: reviewsCount,
    },
    {
      id: 'account',
      label: 'Cuenta',
      icon: User,
    },
  ];

  return (
    <nav
      id="landlord-bottom-navigation"
      aria-label="Navegación del propietario"
      className={cn(
        'relative z-40 w-full shrink-0 border-t border-border/60 bg-card/95 backdrop-blur-xl pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-1 transition-colors md:hidden',
        className,
      )}
    >
      <div className="mx-auto flex max-w-lg items-center justify-around gap-0.5 px-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <m.button
              key={item.id}
              id={`landlord-nav-tab-${item.id}`}
              type="button"
              whileTap={{ scale: 0.94 }}
              onMouseEnter={() => handlePreloadTab(item.id)}
              onFocus={() => handlePreloadTab(item.id)}
              onPointerDown={() => handlePreloadTab(item.id)}
              onClick={() => onTabChange(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'group relative flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-medium transition-colors cursor-pointer touch-manipulation',
                isActive
                  ? 'text-sage-foreground font-semibold'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {isActive && (
                <m.span
                  layoutId="active-landlord-bottom-nav-indicator"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  className="absolute top-0 h-0.5 w-8 rounded-full bg-sage"
                />
              )}
              <div
                className={cn(
                  'relative inline-flex h-7 w-11 items-center justify-center rounded-full transition-colors duration-200',
                  isActive ? 'bg-sage/14 text-sage-foreground' : '',
                )}
              >
                <Icon
                  className={cn(
                    'h-5 w-5 transition-transform duration-200',
                    isActive ? 'scale-105 text-sage-foreground stroke-[2.2]' : 'stroke-[1.75]',
                  )}
                />
                {item.badge !== undefined && (
                  <span className="absolute -top-1 right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-secondary px-1 text-[9px] font-medium text-muted-foreground border border-border/60 tabular-nums shadow-2xs">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </div>
              <span className="max-w-full truncate whitespace-nowrap leading-none tracking-normal">
                {item.label}
              </span>
            </m.button>
          );
        })}
      </div>
    </nav>
  );
}
