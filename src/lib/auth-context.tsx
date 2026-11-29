'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { cacheStore } from '@/lib/cache-store';
import {
  applyOptimisticFavoriteCache,
  clearStoredFavoriteIds,
  FAVORITES_LIST_CACHE_KEY,
  FAVORITES_STORAGE_KEY,
  FAVORITES_UPDATED_EVENT,
  readStoredFavoriteIds,
  refreshFavoritesListCache,
  rollbackOptimisticFavoriteCache,
  runTrackedFavoriteMutation,
  waitForPendingFavoriteMutations,
  writeStoredFavoriteIds,
} from '@/lib/favorites-sync';
import { authService } from '@/services/auth.service';
import { favoritesService } from '@/services/favorites.service';
import { isApiSuccess, LoginError } from './api-response';
import type { UserProfile } from './types';

type AuthContextType = {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  favorites: string[];
  login: (email: string, password: string, turnstileToken?: string) => Promise<void>;
  setSession: (profile: UserProfile, token: string) => void;
  logout: () => void | Promise<void>;
  toggleFavorite: (pensionId: string) => void;
  isFavorite: (pensionId: string) => boolean;
};

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const favoritesRef = useRef<string[]>(favorites);
  favoritesRef.current = favorites;

  const setSession = useCallback((profile: UserProfile, sessionToken: string) => {
    setUser(profile);
    setToken(sessionToken);
    try {
      localStorage.setItem('tunido_user', JSON.stringify(profile));
      localStorage.setItem('tunido_token', sessionToken);
      sessionStorage.removeItem('tunido_guest');
    } catch {}
  }, []);

  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        const savedUser = localStorage.getItem('tunido_user');
        const savedToken = localStorage.getItem('tunido_token');

        if (savedUser && savedToken) {
          const parsed = JSON.parse(savedUser);
          if (isMounted) {
            setUser(parsed);
            setToken(savedToken);
            setIsLoading(false);
          }
          const cleaned = readStoredFavoriteIds();
          if (cleaned.length > 0 && isMounted) {
            setFavorites(cleaned);
            localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(cleaned));
          }
        } else {
          localStorage.removeItem(FAVORITES_STORAGE_KEY);
        }

        const hasCookieSession =
          typeof document !== 'undefined' &&
          (document.cookie.includes('tunido_has_session=1') ||
            document.cookie.includes('tunido_role='));
        if (!savedToken && !hasCookieSession) {
          return;
        }

        const meRes = await authService.getCurrentUserProfile();
        if (!isMounted) return;

        if (isApiSuccess(meRes) && meRes.data?.id) {
          const { token: currentToken, ...profile } = meRes.data;
          setSession(profile, currentToken ?? savedToken ?? '');
        } else if (meRes.statusCode === 401 && savedToken) {
          setUser(null);
          setToken(null);
          try {
            localStorage.removeItem('tunido_token');
            localStorage.removeItem('tunido_user');
            localStorage.removeItem('tunido_favs');
          } catch {}
        }
      } catch {
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void initAuth();

    const handleUnauthorized = () => {
      if (isMounted) {
        setUser(null);
        setToken(null);
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('tunido_auth_unauthorized', handleUnauthorized);
    }

    return () => {
      isMounted = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('tunido_auth_unauthorized', handleUnauthorized);
      }
    };
  }, [setSession]);

  useEffect(() => {
    const handleFavsUpdate = (e: Event) => {
      if (!user) return;
      const customEvent = e as CustomEvent<string[]>;
      if (Array.isArray(customEvent.detail)) {
        setFavorites(customEvent.detail);
      }
    };
    window.addEventListener(FAVORITES_UPDATED_EVENT, handleFavsUpdate);
    return () => {
      window.removeEventListener(FAVORITES_UPDATED_EVENT, handleFavsUpdate);
    };
  }, [user]);

  useEffect(() => {
    if (!token || user?.role !== 'STUDENT') {
      setFavorites([]);
      return;
    }
    let isActive = true;
    void (async () => {
      try {
        await waitForPendingFavoriteMutations();
        const res = await cacheStore.dedupePromise('student:favorites:ids', () =>
          favoritesService.fetchFavoriteIds(),
        );
        if (isActive && isApiSuccess(res) && Array.isArray(res.data)) {
          const ids = res.data;
          setFavorites(ids);
          writeStoredFavoriteIds(ids);
        }
      } catch {}
    })();
    return () => {
      isActive = false;
    };
  }, [token, user?.role]);

  const login = async (email: string, password: string, turnstileToken?: string) => {
    const res = await authService.loginWithCredentials({ email, password, turnstileToken });
    if (!isApiSuccess(res)) {
      throw new LoginError(res);
    }
    setSession(res.data.user, res.data.token);
  };

  const logout = async () => {
    try {
      clearStoredFavoriteIds();
      sessionStorage.removeItem('tunido_stays_count');
      cacheStore.invalidate(/^(student:|landlord:)/);
      await authService.logoutSession();
    } catch {}
    setUser(null);
    setToken(null);
    setFavorites([]);
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/landlord')) {
      window.location.replace('/');
    }
  };

  const toggleFavorite = useCallback(
    (pensionId: string) => {
      if (!user || !token) {
        return;
      }
      const current = favoritesRef.current;
      const wasFav = current.includes(pensionId);
      const next = wasFav ? current.filter((id) => id !== pensionId) : [...current, pensionId];
      favoritesRef.current = next;
      setFavorites(next);
      writeStoredFavoriteIds(next);
      const previousCachedList = applyOptimisticFavoriteCache(pensionId, wasFav);

      const revertFavorite = () => {
        setFavorites((prev) => {
          const reverted = wasFav
            ? prev.includes(pensionId)
              ? prev
              : [...prev, pensionId]
            : prev.filter((id) => id !== pensionId);
          favoritesRef.current = reverted;
          writeStoredFavoriteIds(reverted);
          return reverted;
        });
        rollbackOptimisticFavoriteCache(pensionId, wasFav, previousCachedList);
      };

      void (async () => {
        try {
          const res = await runTrackedFavoriteMutation(pensionId, wasFav);
          if (!isApiSuccess(res)) {
            revertFavorite();
            return;
          }
          if (!wasFav) {
            await refreshFavoritesListCache({ force: true });
          } else {
            cacheStore.setValidating(FAVORITES_LIST_CACHE_KEY, false);
          }
        } catch {
          revertFavorite();
        }
      })();
    },
    [user, token],
  );

  const isFavorite = (pensionId: string) => Boolean(user && favorites.includes(pensionId));

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user,
        isLoading,
        favorites,
        login,
        setSession,
        logout,
        toggleFavorite,
        isFavorite,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
