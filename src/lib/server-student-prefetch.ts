import { headers } from 'next/headers';
import type { InitialPrefetchData } from '@/components/shells/role-router';
import { env } from '@/env';
import type { paths } from '@/lib/api-schema';
import { extractServerGeoLocation } from '@/lib/server-geo';
import type { CityInfo, PensionItem, UniversityInfo } from '@/lib/types';
import { mapCityDto } from '@/services/locations.service';
import { mapUniversityDto } from '@/services/universities.service';

type InitialPensionsFetchResult = {
  items: PensionItem[];
  total?: number;
};

type PensionDetailEnvelope =
  paths['/pensions/{idOrSlug}']['get']['responses'][200]['content']['application/json'];
type PensionsEnvelope = paths['/pensions']['get']['responses'][200]['content']['application/json'];
type CitiesEnvelope = paths['/cities']['get']['responses'][200]['content']['application/json'];
type UniversitiesEnvelope =
  paths['/universities']['get']['responses'][200]['content']['application/json'];

function getApiBaseUrl(): string {
  return env.API_INTERNAL_URL.replace(/\/+$/, '');
}

export async function fetchPublicPensionDetail(idOrSlug: string): Promise<PensionItem | null> {
  const response = await fetch(`${getApiBaseUrl()}/pensions/${encodeURIComponent(idOrSlug)}`, {
    next: { revalidate: 60 },
    signal: AbortSignal.timeout(4000),
  });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`No se pudo obtener la pensión (${response.status}).`);
  }
  const { data } = (await response.json()) as PensionDetailEnvelope;
  return data;
}

export async function fetchInitialPensions(
  baseUrl: string,
  options?: {
    latitude?: number;
    longitude?: number;
    radiusKm?: number;
    limit?: number;
    page?: number;
  },
): Promise<InitialPensionsFetchResult> {
  try {
    const query = new URLSearchParams({
      limit: String(options?.limit ?? 12),
      page: String(options?.page ?? 1),
      sortBy: 'relevance',
      view: 'card',
    });
    if (typeof options?.latitude === 'number' && typeof options?.longitude === 'number') {
      query.set('latitude', String(options.latitude));
      query.set('longitude', String(options.longitude));
      query.set('radiusKm', String(options.radiusKm ?? 30));
    }
    const response = await fetch(`${baseUrl}/pensions?${query}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      return { items: [] };
    }
    const { data } = (await response.json()) as PensionsEnvelope;
    return { items: [...data.items], total: data.total };
  } catch {
    return { items: [] };
  }
}

export async function fetchInitialCities(baseUrl: string): Promise<CityInfo[]> {
  try {
    const response = await fetch(`${baseUrl}/cities`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      return [];
    }
    const { data } = (await response.json()) as CitiesEnvelope;
    return data.map(mapCityDto);
  } catch {
    return [];
  }
}

export async function fetchInitialUniversities(baseUrl: string): Promise<UniversityInfo[]> {
  try {
    const response = await fetch(`${baseUrl}/universities?includeCampuses=false`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      return [];
    }
    const { data } = (await response.json()) as UniversitiesEnvelope;
    return data.map(mapUniversityDto);
  } catch {
    return [];
  }
}

export async function getStudentInitialData(options?: {
  city?: string;
}): Promise<InitialPrefetchData> {
  const baseUrl = getApiBaseUrl();
  const [requestHeaders, initialCitiesResult, initialUniversitiesResult] = await Promise.all([
    headers(),
    fetchInitialCities(baseUrl),
    fetchInitialUniversities(baseUrl),
  ]);

  const targetCity = options?.city
    ? initialCitiesResult.find((c) => c.name.toLowerCase() === options.city?.toLowerCase())
    : undefined;

  const initialPensionsResult = await fetchInitialPensions(
    baseUrl,
    targetCity
      ? {
          latitude: targetCity.latitude,
          longitude: targetCity.longitude,
          radiusKm: 30,
        }
      : undefined,
  );

  return {
    pensions: initialPensionsResult.items,
    totalPensions: initialPensionsResult.total,
    cities: initialCitiesResult,
    universities: initialUniversitiesResult,
    serverGeo: extractServerGeoLocation(requestHeaders),
  };
}
