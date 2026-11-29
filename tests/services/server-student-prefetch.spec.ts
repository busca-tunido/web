import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/env', () => ({
  env: {
    API_INTERNAL_URL: 'http://localhost:4000/',
    NEXT_PUBLIC_API_URL: '/api',
  },
}));

import { fetchInitialUniversities, fetchPublicPensionDetail } from '@/lib/server-student-prefetch';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('server-side student prefetch', () => {
  it('loads public pension detail through the internal API URL', async () => {
    const pension = { id: '6978be4c0b1088e470530b10', title: 'Residencia estudiantil' };
    const fetch = vi.fn().mockResolvedValue(Response.json({ success: true, data: pension }));
    vi.stubGlobal('fetch', fetch);

    await expect(fetchPublicPensionDetail('residencia con patio')).resolves.toEqual(pension);
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/pensions/residencia%20con%20patio',
      expect.objectContaining({ next: { revalidate: 60 } }),
    );
  });

  it('distinguishes a missing listing from an API outage', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn()
        .mockResolvedValueOnce(new Response(null, { status: 404 }))
        .mockResolvedValueOnce(new Response(null, { status: 503 })),
    );

    await expect(fetchPublicPensionDetail('residencia')).resolves.toBeNull();
    await expect(fetchPublicPensionDetail('residencia')).rejects.toThrow('503');
  });

  it('preserves nearby pension counts from the university catalog', async () => {
    const university = {
      id: 'cm6zce3vr000008l25gwj7eaq',
      name: 'Universidad de Chile',
      _count: { students: 24, nearbyPensions: 8 },
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ data: [university] })));

    await expect(fetchInitialUniversities('http://localhost:4000')).resolves.toMatchObject([
      university,
    ]);
  });
});
