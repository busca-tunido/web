'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { countActiveFilters } from '@/lib/filter-chips';
import type { SearchFilters } from '@/lib/types';

export type SearchFiltersContextType = {
  filters: SearchFilters;
  setFilters: React.Dispatch<React.SetStateAction<SearchFilters>>;
  resetFilters: () => void;
  activeFilterCount: number;
};

export type SearchFiltersProviderProps = {
  children: React.ReactNode;
  initialFilters?: SearchFilters;
};

const DEFAULT_FILTERS: SearchFilters = {
  query: '',
};

const SearchFiltersContext = createContext<SearchFiltersContextType | null>(null);

export function SearchFiltersProvider({ children, initialFilters }: SearchFiltersProviderProps) {
  const [filters, setFilters] = useState<SearchFilters>(() => initialFilters ?? DEFAULT_FILTERS);

  useEffect(() => {
    if (initialFilters || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const uni = params.get('uni');
    if (uni) {
      setFilters((prev) => ({
        ...prev,
        query: uni || prev.query,
      }));
    }
  }, [initialFilters]);

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, []);

  const activeFilterCount = useMemo(() => countActiveFilters(filters), [filters]);

  const value = useMemo<SearchFiltersContextType>(
    () => ({
      filters,
      setFilters,
      resetFilters,
      activeFilterCount,
    }),
    [filters, resetFilters, activeFilterCount],
  );

  return <SearchFiltersContext.Provider value={value}>{children}</SearchFiltersContext.Provider>;
}

export function useSearchFilters(): SearchFiltersContextType {
  const context = useContext(SearchFiltersContext);
  if (!context) {
    throw new Error('useSearchFilters must be used within a SearchFiltersProvider');
  }
  return context;
}
