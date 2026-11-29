'use client';

import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import { env } from '@/env';

type TurnstileClient = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      language: string;
      size: 'flexible';
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    },
  ) => string;
  remove: (widgetId: string) => void;
};

export function TurnstileChallenge({ onToken }: { onToken: (token: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const siteKey = env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    const client = (window as Window & { turnstile?: TurnstileClient }).turnstile;
    if (!ready || !client || !container.current || !siteKey) return;

    const widget = client.render(container.current, {
      sitekey: siteKey,
      language: 'es',
      size: 'flexible',
      callback: (token) => {
        setFailed(false);
        onToken(token);
      },
      'expired-callback': () => onToken(''),
      'error-callback': () => {
        setFailed(true);
        onToken('');
      },
    });
    return () => client.remove(widget);
  }, [ready, onToken]);

  if (!siteKey) {
    return <p role="alert">La verificación de seguridad no está disponible.</p>;
  }

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
        onError={() => setFailed(true)}
      />
      <div ref={container} />
      {failed && <p role="alert">No se pudo cargar la verificación de seguridad.</p>}
    </>
  );
}
