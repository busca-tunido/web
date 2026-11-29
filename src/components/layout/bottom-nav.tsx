'use client';

import type { ComponentType, Ref } from 'react';
import type { AnimatedIconHandle, AnimatedIconProps } from '@/components/ui/animated-icon.types';
import { CompassIcon } from '@/components/ui/compass';
import { HeartIcon } from '@/components/ui/heart';
import { HistoryIcon } from '@/components/ui/history';
import { MapPinIcon } from '@/components/ui/map-pin';
import { UserIcon } from '@/components/ui/user';
import { useAnimatedIconTrigger } from '@/hooks/use-animated-icon';
import { useAuth } from '@/lib/auth-context';
import { preloadStudentModalChunk, preloadStudentTab } from '@/lib/student-prefetch';
import type { NavTab } from '@/lib/types';

type BottomNavIcon = ComponentType<AnimatedIconProps & { ref?: Ref<AnimatedIconHandle> }>;

type BottomNavItem = {
  id: NavTab;
  label: string;
  icon: BottomNavIcon;
  badge?: number;
};

function BottomNavTabButton({
  item,
  isActive,
  onSelect,
  onPreload,
}: {
  item: BottomNavItem;
  isActive: boolean;
  onSelect: () => void;
  onPreload: () => void;
}) {
  const Icon = item.icon;
  const { iconRef, start, triggerProps } = useAnimatedIconTrigger();

  return (
    <button
      id={`nav-tab-${item.id}`}
      type="button"
      {...triggerProps}
      onMouseEnter={() => {
        triggerProps.onMouseEnter();
        onPreload();
      }}
      onFocus={() => {
        onPreload();
      }}
      onPointerDown={() => {
        onPreload();
      }}
      onClick={() => {
        start();
        onSelect();
      }}
      aria-current={isActive ? 'page' : undefined}
      className={`group relative flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-medium transition-colors duration-150 active:scale-95 touch-manipulation cursor-pointer ${
        isActive
          ? 'text-sage-foreground font-semibold'
          : 'text-muted-foreground hover:text-foreground'
      }`}
    >
      {isActive && (
        <span
          aria-hidden="true"
          className="absolute top-0 h-0.5 w-8 rounded-full bg-sage transition-all duration-200"
        />
      )}
      <span
        className={`relative inline-flex h-7 w-11 items-center justify-center rounded-full transition-colors duration-200 ${
          isActive ? 'bg-sage/14 text-sage-foreground' : ''
        }`}
      >
        <Icon
          ref={iconRef}
          size={20}
          className={`transition-transform duration-200 ${
            isActive ? 'scale-105 text-sage-foreground' : ''
          }`}
        />
        {item.badge !== undefined && item.badge > 0 && (
          <span className="absolute -top-1 right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground tabular-nums animate-in zoom-in duration-150">
            {item.badge}
          </span>
        )}
      </span>
      <span className="max-w-full truncate whitespace-nowrap leading-none tracking-normal">
        {item.label}
      </span>
    </button>
  );
}

type BottomNavProps = {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onOpenAuthModal?: () => void;
};

export function BottomNav({ activeTab, onTabChange, onOpenAuthModal }: BottomNavProps) {
  const { user, favorites } = useAuth();
  const isAuthenticated = Boolean(user);

  const navItems: BottomNavItem[] = [
    { id: 'explore', label: 'Explorar', icon: CompassIcon },
    { id: 'favorites', label: 'Favoritos', icon: HeartIcon, badge: user ? favorites.length : 0 },
    { id: 'map', label: 'Mapa', icon: MapPinIcon },
    { id: 'history', label: 'Estadías', icon: HistoryIcon },
    { id: 'account', label: 'Cuenta', icon: UserIcon },
  ];

  return (
    <nav
      id="main-bottom-navigation"
      aria-label="Navegación principal"
      className="relative z-40 w-full shrink-0 border-t border-border/60 bg-card/95 backdrop-blur-xl pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-1 transition-colors md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-center justify-around gap-0.5 px-1.5">
        {navItems.map((item) => (
          <BottomNavTabButton
            key={item.id}
            item={item}
            isActive={activeTab === item.id}
            onPreload={() => {
              if (item.id === 'account' && !user) {
                preloadStudentModalChunk('auth');
                return;
              }
              preloadStudentTab(item.id, { isAuthenticated });
            }}
            onSelect={() => {
              if (item.id === 'account' && !user) {
                preloadStudentModalChunk('auth');
                onOpenAuthModal?.();
                return;
              }
              onTabChange(item.id);
              if (!user && (item.id === 'favorites' || item.id === 'history')) {
                preloadStudentModalChunk('auth');
                onOpenAuthModal?.();
              }
            }}
          />
        ))}
      </div>
    </nav>
  );
}
