import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FavoritesScreen } from '@/components/favorites/favorites-screen';
import { NavigationProvider } from '@/contexts/navigation-context';
import { useStudentFavorites } from '@/hooks/use-student-favorites';
import { createSuccess } from '@/lib/api-response';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { cacheStore } from '@/lib/cache-store';
import { FAVORITES_LIST_CACHE_KEY } from '@/lib/favorites-sync';
import { preloadStudentTab } from '@/lib/student-prefetch';
import type { FavoritePensionSummaryDto, PensionItem } from '@/lib/types';
import { authService } from '@/services/auth.service';
import { favoritesService } from '@/services/favorites.service';

const mockPensionSummaryOne: FavoritePensionSummaryDto = {
  id: 'pen-1',
  slug: 'pension-1',
  title: 'Pensión Uno',
  city: 'Santiago',
  neighborhood: 'Centro',
  baseMonthlyPrice: 220000,
  ratingAverage: 4.7,
  ratingCount: 10,
  images: [],
  verificationStatus: 'OFFICIALLY_VERIFIED',
};

const mockPensionSummaryTwo: FavoritePensionSummaryDto = {
  id: 'pen-2',
  slug: 'pension-2',
  title: 'Pensión Dos Agregada',
  city: 'Viña del Mar',
  neighborhood: 'Recreo',
  baseMonthlyPrice: 260000,
  ratingAverage: 4.9,
  ratingCount: 6,
  images: [],
  verificationStatus: 'COMMUNITY_VERIFIED',
};

const mockAllPensionItemOne: PensionItem = {
  ...mockPensionSummaryOne,
  description: 'Descripción pensión 1',
  address: 'Calle 1',
  latitude: -33.45,
  longitude: -70.65,
  currency: 'CLP',
  waterIncluded: true,
  electricityIncluded: true,
  gasIncluded: true,
  internetIncluded: true,
  guestsAllowed: true,
  smokingAllowed: false,
  petsAllowed: false,
  genderPreference: 'ANY',
  verificationStatus: 'OFFICIALLY_VERIFIED',
  isActive: true,
  reviewsCount: 10,
  images: [],
  amenities: [],
  nearbyUniversities: [],
  rooms: [],
  _count: { reviews: 10, rooms: 1 },
};

function HeartToggleButton({ pensionId }: { pensionId: string }) {
  const { toggleFavorite, favorites } = useAuth();
  return (
    <button
      type="button"
      data-testid={`toggle-${pensionId}`}
      onClick={() => toggleFavorite(pensionId)}
    >
      fav-count:{favorites.length}
    </button>
  );
}

describe('Favorites cache synchronization & exact skeleton counts', () => {
  beforeEach(() => {
    cacheStore.clear();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cacheStore.clear();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('shows newly favorited pension in FavoritesScreen without page reload even when favorites list was prefetched', async () => {
    localStorage.setItem(
      'tunido_user',
      JSON.stringify({
        id: 'stu-1',
        email: 'ana@uchile.cl',
        firstName: 'Ana',
        lastName: 'Valdés',
        role: 'STUDENT',
      }),
    );
    localStorage.setItem('tunido_token', 'tok-student');
    localStorage.setItem('tunido_favs', JSON.stringify(['pen-1']));

    vi.spyOn(authService, 'getCurrentUserProfile').mockResolvedValue(
      createSuccess({
        id: 'stu-1',
        email: 'ana@uchile.cl',
        firstName: 'Ana',
        lastName: 'Valdés',
        role: 'STUDENT',
        isEmailVerified: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        token: 'tok-student',
      }),
    );
    vi.spyOn(favoritesService, 'fetchFavoriteIds').mockResolvedValue(createSuccess(['pen-1']));

    let serverFavorites: FavoritePensionSummaryDto[] = [mockPensionSummaryOne];
    vi.spyOn(favoritesService, 'fetchStudentFavorites').mockImplementation(async () =>
      createSuccess([...serverFavorites]),
    );
    vi.spyOn(favoritesService, 'toggleFavorite').mockImplementation(async (pensionId, wasFav) => {
      if (!wasFav && pensionId === 'pen-2') {
        serverFavorites = [mockPensionSummaryOne, mockPensionSummaryTwo];
      }
      return createSuccess({ isFavorite: !wasFav });
    });

    cacheStore.set(FAVORITES_LIST_CACHE_KEY, [mockPensionSummaryOne], false);

    render(
      <AuthProvider>
        <NavigationProvider initialTab="explore">
          <HeartToggleButton pensionId="pen-2" />
          <FavoritesScreen
            allPensions={[mockAllPensionItemOne]}
            onSelectPension={vi.fn()}
            onExplore={vi.fn()}
          />
        </NavigationProvider>
      </AuthProvider>,
    );

    expect(await screen.findByText('Pensión Uno')).toBeDefined();
    expect(screen.queryByText('Pensión Dos Agregada')).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByTestId('toggle-pen-2'));
    });

    expect(screen.getByTestId('toggle-pen-2').textContent).toBe('fav-count:2');
    expect(await screen.findByText('Pensión Dos Agregada')).toBeDefined();
    expect(screen.getByText('Pensión Uno')).toBeDefined();
  });

  it('initializes synchronously from prefetched cacheStore for instant tab switch', async () => {
    cacheStore.set(FAVORITES_LIST_CACHE_KEY, [mockPensionSummaryOne, mockPensionSummaryTwo], false);
    const fetchSpy = vi
      .spyOn(favoritesService, 'fetchStudentFavorites')
      .mockResolvedValue(createSuccess([mockPensionSummaryOne, mockPensionSummaryTwo]));

    const { result } = renderHook(() => useStudentFavorites(['pen-1', 'pen-2']));

    expect(result.current.isLoading).toBe(false);
    expect(result.current.favoritePensions).toHaveLength(2);
    expect(fetchSpy).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(result.current.favorites).toEqual(['pen-1', 'pen-2']);
    });
  });

  it('renders exact saved favorites skeleton count (never hardcoded 4) for 0 and N saved favorites', async () => {
    localStorage.setItem(
      'tunido_user',
      JSON.stringify({
        id: 'stu-2',
        email: 'luis@uchile.cl',
        firstName: 'Luis',
        lastName: 'Pérez',
        role: 'STUDENT',
      }),
    );
    localStorage.setItem('tunido_token', 'tok-student-2');
    localStorage.setItem('tunido_favs', JSON.stringify(['pen-1', 'pen-2']));

    vi.spyOn(authService, 'getCurrentUserProfile').mockResolvedValue(
      createSuccess({
        id: 'stu-2',
        email: 'luis@uchile.cl',
        firstName: 'Luis',
        lastName: 'Pérez',
        role: 'STUDENT',
        isEmailVerified: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        token: 'tok-student-2',
      }),
    );
    vi.spyOn(favoritesService, 'fetchFavoriteIds').mockResolvedValue(
      createSuccess(['pen-1', 'pen-2']),
    );
    vi.spyOn(favoritesService, 'fetchStudentFavorites').mockImplementation(
      () => new Promise(() => {}),
    );

    const { container, unmount } = render(
      <AuthProvider>
        <NavigationProvider initialTab="favorites">
          <FavoritesScreen allPensions={[]} onSelectPension={vi.fn()} onExplore={vi.fn()} />
        </NavigationProvider>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Cargando 2 alojamientos guardados...')).toBeDefined();
    });
    const gridTwo = container.querySelector('#favorites-screen-view .grid');
    expect(gridTwo?.children.length).toBe(2);
    unmount();

    cacheStore.clear();
    localStorage.setItem('tunido_favs', JSON.stringify([]));
    vi.spyOn(favoritesService, 'fetchFavoriteIds').mockResolvedValue(createSuccess([]));

    const zeroResult = render(
      <AuthProvider>
        <NavigationProvider initialTab="favorites">
          <FavoritesScreen allPensions={[]} onSelectPension={vi.fn()} onExplore={vi.fn()} />
        </NavigationProvider>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Cargando tus alojamientos guardados...')).toBeDefined();
    });
    const gridZero = zeroResult.container.querySelector('#favorites-screen-view .grid');
    expect(gridZero?.children.length ?? 0).toBe(0);
    expect(screen.queryByText('Aún no has guardado alojamientos favoritos')).toBeNull();
  });

  it('keeps preloadStudentTab smoke check working without overwriting newer mutations', async () => {
    vi.spyOn(favoritesService, 'fetchStudentFavorites').mockResolvedValue(
      createSuccess([mockPensionSummaryOne]),
    );
    preloadStudentTab('favorites', { isAuthenticated: true });
    expect(cacheStore.get(FAVORITES_LIST_CACHE_KEY)).toBeUndefined();
  });
});
