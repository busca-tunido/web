'use client';

import { Loader2, LocateOff, X } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { useEffect, useState } from 'react';
import { LocateIcon } from '@/components/ui/locate';
import { useAnimatedIconTrigger } from '@/hooks/use-animated-icon';
import type { BrowserLocation, LocationSource, LocationStatus } from '@/lib/use-user-location';

export const LOCATION_INFO_HIDE_DELAY_MS = 4_500;

type UserLocationControlProps = {
  location: BrowserLocation | null;
  source: LocationSource;
  status: LocationStatus;
  error: string | null;
  onRequestLocation: () => Promise<BrowserLocation | null>;
  onLocated: (location: BrowserLocation) => void;
  className?: string;
};

export function UserLocationControl({
  location,
  source,
  status,
  error,
  onRequestLocation,
  onLocated,
  className,
}: UserLocationControlProps) {
  const [attempt, setAttempt] = useState(0);
  const [hiddenKey, setHiddenKey] = useState<string | null>(null);
  const {
    iconRef: locateIconRef,
    start: startLocateAnimation,
    triggerProps: locateTriggerProps,
  } = useAnimatedIconTrigger();
  const locating = status === 'locating';
  const isReadyWithBrowserLocation = status === 'ready' && Boolean(location);
  const isLocationFailed =
    !locating &&
    !location &&
    (Boolean(error) ||
      status === 'denied' ||
      status === 'timeout' ||
      status === 'unavailable' ||
      status === 'unsupported' ||
      source === 'default');
  const messageKey = `${status}:${error ?? ''}:${source}:${location?.timestamp ?? ''}:${attempt}`;
  const isMessageVisible = !isLocationFailed && (locating || hiddenKey !== messageKey);

  useEffect(() => {
    if (isReadyWithBrowserLocation && location?.timestamp !== undefined) {
      startLocateAnimation();
    }
  }, [isReadyWithBrowserLocation, location?.timestamp, startLocateAnimation]);

  useEffect(() => {
    if (locating || isLocationFailed) return;
    const timer = window.setTimeout(() => {
      setHiddenKey(messageKey);
    }, LOCATION_INFO_HIDE_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [locating, isLocationFailed, messageKey]);

  const handleLocate = async (): Promise<void> => {
    setAttempt((value) => value + 1);
    const nextLocation = await onRequestLocation();
    if (nextLocation) onLocated(nextLocation);
  };

  const buttonTitle = isLocationFailed
    ? (error ?? 'Ubicación no disponible. Pulsa para volver a intentar.')
    : 'Actualizar y centrar mi ubicación';

  return (
    <div
      className={`flex max-w-[min(15.5rem,calc(100vw-2rem))] flex-col items-end gap-2 ${className ?? ''}`}
    >
      <AnimatePresence>
        {isMessageVisible && (
          <m.div
            key={locating ? 'locating' : 'info'}
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="flex items-start gap-2 rounded-xl border border-border/80 bg-card/95 px-3 py-2 text-[11px] leading-snug text-foreground shadow-lg backdrop-blur-md"
          >
            <div className="min-w-0 flex-1">
              {locating ? (
                <p role="status">Obteniendo tu ubicación…</p>
              ) : location ? (
                <p role="status">
                  Precisión aproximada: {Math.ceil(location.accuracy).toLocaleString('es-CL')} m.
                </p>
              ) : (
                <p role="status">
                  {source === 'saved'
                    ? 'Centrado en tu última ubicación guardada.'
                    : 'Ubicación aproximada por red.'}
                </p>
              )}
              {location && !locating && (
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  El círculo azul indica el margen de precisión.
                </p>
              )}
            </div>
            {!locating && (
              <button
                type="button"
                onClick={() => setHiddenKey(messageKey)}
                aria-label="Cerrar aviso de ubicación"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </m.div>
        )}
      </AnimatePresence>
      <button
        type="button"
        id="center-user-location-btn"
        {...(isLocationFailed ? {} : locateTriggerProps)}
        onClick={() => {
          startLocateAnimation();
          void handleLocate();
        }}
        disabled={locating}
        className={`flex size-12 shrink-0 items-center justify-center rounded-full border border-border/80 bg-card/95 shadow-lg backdrop-blur-md transition hover:bg-secondary active:scale-90 disabled:opacity-60 cursor-pointer ${
          isLocationFailed ? 'text-muted-foreground' : 'text-primary'
        }`}
        title={buttonTitle}
        aria-label={buttonTitle}
        aria-busy={locating}
      >
        {locating ? (
          <Loader2 aria-hidden="true" className="size-5 animate-spin" />
        ) : isLocationFailed ? (
          <LocateOff aria-hidden="true" className="size-5" />
        ) : (
          <LocateIcon ref={locateIconRef} size={20} />
        )}
      </button>
    </div>
  );
}
