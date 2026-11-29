'use client';

import { Filter, MapPin, X } from 'lucide-react';
import { useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import { SearchIcon } from '@/components/ui/search';
import { useAnimatedIconTrigger } from '@/hooks/use-animated-icon';
import { countActiveFilters, getSortedFilterChips } from '@/lib/filter-chips';
import type { SearchFilters } from '@/lib/types';

type TopSearchBarProps = {
  filters: SearchFilters;
  onFilterChange: (filters: SearchFilters) => void;
  onOpenFilterDrawer?: () => void;
  selectedCityName?: string;
  onClearCity?: () => void;
  onResetFilters?: () => void;
};

export function TopSearchBar({
  filters,
  onFilterChange,
  onOpenFilterDrawer,
  selectedCityName,
  onClearCity,
  onResetFilters,
}: TopSearchBarProps) {
  const activeFiltersCount = useMemo(
    () =>
      countActiveFilters(filters, {
        includeCity: true,
        selectedCityName,
        includeSort: true,
      }),
    [filters, selectedCityName],
  );

  const sortedChips = useMemo(() => getSortedFilterChips(filters), [filters]);
  const {
    iconRef: searchIconRef,
    start: startSearchAnimation,
    stop: stopSearchAnimation,
  } = useAnimatedIconTrigger();

  return (
    <header className="sticky top-0 z-40 w-full shrink-0 border-b border-border/60 bg-background/90 px-3 sm:px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2.5 backdrop-blur-xl transition-colors md:hidden">
      <div className="w-full flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <SearchIcon
              ref={searchIconRef}
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id="top-search-input"
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={Boolean(filters.query)}
              aria-controls="top-search-filter-chips"
              maxLength={100}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={filters.query}
              onFocus={startSearchAnimation}
              onBlur={stopSearchAnimation}
              onChange={(e) => onFilterChange({ ...filters, query: e.target.value })}
              placeholder="Buscar pensión o universidad..."
              className="h-11 w-full rounded-full border border-sage/25 bg-card/90 pl-10 pr-9 text-sm text-foreground placeholder:text-muted-foreground shadow-sm focus:border-sage focus:outline-none focus:ring-2 focus:ring-sage/20 transition-colors"
            />
            {filters.query && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filters, query: '' })}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            id="open-filter-drawer-button"
            type="button"
            onClick={onOpenFilterDrawer}
            className={`relative flex h-11 min-w-[44px] shrink-0 items-center justify-center rounded-full border px-3 transition-colors ${
              activeFiltersCount > 0
                ? 'border-sage/40 bg-sage/15 text-sage-foreground font-semibold'
                : 'border-sage/25 bg-sage/8 text-sage-foreground hover:bg-sage/15'
            }`}
            aria-label="Abrir filtros"
          >
            <Filter className="h-4 w-4" />
            {activeFiltersCount > 0 && (
              <span className="ml-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-sage px-1 text-[10px] font-bold text-white">
                {activeFiltersCount}
              </span>
            )}
          </button>
        </div>

        <div className="relative -mx-3 sm:-mx-4">
          <div
            id="top-search-filter-chips"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar px-3 sm:px-4 pr-10 py-0.5 min-w-0 w-full"
          >
            {sortedChips.map((chip) => {
              const active = chip.isActive(filters);
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => onFilterChange(chip.toggle(filters))}
                  className={`flex min-h-9 items-center justify-center rounded-full border px-3.5 text-xs whitespace-nowrap shrink-0 cursor-pointer select-none transition-colors ${
                    active
                      ? (chip.activeColorClass ??
                        'border-sage/40 bg-sage/15 text-sage-foreground font-semibold ring-1 ring-sage/30')
                      : (chip.textColorClass ??
                        'border-border/60 bg-card/60 text-muted-foreground hover:text-foreground hover:border-border font-medium')
                  }`}
                  aria-pressed={active}
                >
                  <span>{chip.label}</span>
                </button>
              );
            })}

            {activeFiltersCount > 0 && onResetFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="min-h-9 px-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer underline underline-offset-2 whitespace-nowrap"
              >
                Limpiar
              </button>
            )}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-background/95 to-transparent"
          />
        </div>

        {selectedCityName && (
          <div className="flex items-center gap-2">
            <Badge
              variant="secondary"
              className="flex items-center gap-1.5 border border-primary/30 bg-primary/10 text-primary px-3 py-1 rounded-full text-xs font-medium"
            >
              <MapPin className="h-3 w-3" />
              <span>{selectedCityName}</span>
              {onClearCity && (
                <button
                  type="button"
                  onClick={onClearCity}
                  className="ml-1 hover:opacity-75"
                  aria-label="Quitar filtro de ciudad"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </Badge>
          </div>
        )}
      </div>
    </header>
  );
}
