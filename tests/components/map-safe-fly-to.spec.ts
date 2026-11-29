import type * as Leaflet from 'leaflet';
import { describe, expect, it, vi } from 'vitest';
import { safeFlyTo } from '@/components/map/map-screen';

function createMockLeafletMap(options: {
  clientWidth: number;
  clientHeight: number;
  sizeX: number;
  sizeY: number;
  afterInvalidateSize?: { x: number; y: number };
}) {
  let currentSize = { x: options.sizeX, y: options.sizeY };
  const container = {
    clientWidth: options.clientWidth,
    clientHeight: options.clientHeight,
  } as HTMLElement;

  const invalidateSize = vi.fn(() => {
    if (options.afterInvalidateSize) {
      currentSize = options.afterInvalidateSize;
    }
  });
  const flyTo = vi.fn();
  const setView = vi.fn();
  const stop = vi.fn();

  const map = {
    getContainer: () => container,
    getSize: () => currentSize,
    invalidateSize,
    flyTo,
    setView,
    stop,
  } as unknown as Leaflet.Map;

  return { map, invalidateSize, flyTo, setView, stop };
}

describe('safeFlyTo', () => {
  it('falls back to setView without animation when map size is zero', () => {
    const { map, invalidateSize, flyTo, setView, stop } = createMockLeafletMap({
      clientWidth: 0,
      clientHeight: 0,
      sizeX: 0,
      sizeY: 0,
    });

    safeFlyTo(map, -36.827, -73.0498, 13, { duration: 1.2 });

    expect(invalidateSize).not.toHaveBeenCalled();
    expect(flyTo).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(setView).toHaveBeenCalledWith([-36.827, -73.0498], 13, { animate: false });
  });

  it('invalidates size synchronously before calling flyTo when container is visible', () => {
    const { map, invalidateSize, flyTo, setView } = createMockLeafletMap({
      clientWidth: 1280,
      clientHeight: 720,
      sizeX: 0,
      sizeY: 0,
      afterInvalidateSize: { x: 1280, y: 720 },
    });

    safeFlyTo(map, -36.827, -73.0498, 13, { duration: 1.2 });

    expect(invalidateSize).toHaveBeenCalledWith({ animate: false });
    expect(setView).not.toHaveBeenCalled();
    expect(flyTo).toHaveBeenCalledWith([-36.827, -73.0498], 13, { duration: 1.2 });
  });

  it('ignores non-finite coordinates without mutating the map', () => {
    const { map, invalidateSize, flyTo, setView } = createMockLeafletMap({
      clientWidth: 1280,
      clientHeight: 720,
      sizeX: 1280,
      sizeY: 720,
    });

    safeFlyTo(map, Number.NaN, -73.0498, 13);

    expect(invalidateSize).not.toHaveBeenCalled();
    expect(flyTo).not.toHaveBeenCalled();
    expect(setView).not.toHaveBeenCalled();
  });
});
