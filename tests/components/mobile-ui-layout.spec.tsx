import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthModal } from '@/components/auth/auth-modal';
import { PublicNavHeader } from '@/components/common/public-nav-header';
import { FavoritesGuestIncentive } from '@/components/favorites/favorites-guest-incentive';
import { HistoryGuestIncentive } from '@/components/history/history-guest-incentive';
import { BottomNav } from '@/components/layout/bottom-nav';
import { UserLocationControl } from '@/components/map/user-location-control';

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    user: null,
    isAuthenticated: false,
    isLoading: false,
    favorites: [],
    login: vi.fn(),
    logout: vi.fn(),
    setSession: vi.fn(),
  }),
}));

vi.mock('motion/react', async () => {
  const { createElement } = await import('react');
  const motionTags = new Proxy(
    {},
    {
      get: (_target, tag: string) => {
        return ({
          children,
          initial: _initial,
          animate: _animate,
          exit: _exit,
          variants: _variants,
          transition: _transition,
          whileHover: _whileHover,
          whileTap: _whileTap,
          layout: _layout,
          layoutId: _layoutId,
          ...domProps
        }: Record<string, unknown>) => createElement(tag, domProps, children as ReactNode);
      },
    },
  );
  return {
    motion: motionTags,
    m: motionTags,
    AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
    useAnimation: () => ({ start: vi.fn(), stop: vi.fn(), set: vi.fn() }),
  };
});

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
});

describe('Mobile UI regression safeguards', () => {
  it('renders BottomNav as an in-flow shrink-0 bar with single-line labels', () => {
    const { container } = render(<BottomNav activeTab="history" onTabChange={vi.fn()} />);
    const nav = container.querySelector('#main-bottom-navigation');
    expect(nav).not.toBeNull();
    expect(nav?.className).toContain('shrink-0');
    expect(nav?.className).not.toContain('fixed');

    for (const label of ['Explorar', 'Favoritos', 'Mapa', 'Estadías', 'Cuenta']) {
      const span = screen.getByText(label);
      expect(span.className).toContain('whitespace-nowrap');
    }
  });

  it('keeps guest incentive CTA buttons full-height in vertical flex-col layouts', () => {
    const onOpenAuth = vi.fn();
    render(
      <>
        <FavoritesGuestIncentive onOpenAuth={onOpenAuth} />
        <HistoryGuestIncentive onOpenAuth={onOpenAuth} />
      </>,
    );

    const buttons = screen.getAllByRole('button', { name: /iniciar sesión o registrarme/i });
    expect(buttons).toHaveLength(2);
    for (const btn of buttons) {
      expect(btn.className).toContain('min-h-12');
      expect(btn.className).toContain('w-full');
      expect(btn.className.split(/\s+/)).not.toContain('flex-1');
    }
  });

  it('hides redundant PublicNavHeader title on narrow mobile screens to prevent logo overlap', () => {
    render(<PublicNavHeader title="Preguntas Frecuentes" />);
    const titleEl = screen.getByText('Preguntas Frecuentes');
    expect(titleEl.className).toContain('hidden');
    expect(titleEl.className).toContain('sm:inline-block');
  });

  it('opens AuthModal using h-dvh and overscroll-contain without locking document.body overflow', () => {
    document.body.style.overflow = '';
    render(<AuthModal isOpen={true} onClose={vi.fn()} />);

    const backdrop = document.querySelector('#auth-modal-backdrop');
    expect(backdrop).not.toBeNull();
    expect(backdrop?.className).toContain('h-dvh');
    expect(backdrop?.className).toContain('overscroll-contain');
    expect(document.body.style.overflow).toBe('');
  });

  it('allows manually dismissing the UserLocationControl status tooltip', () => {
    render(
      <UserLocationControl
        location={{ latitude: -33.046, longitude: -71.62, accuracy: 19, timestamp: 1794614400000 }}
        source="browser"
        status="ready"
        error={null}
        onRequestLocation={vi.fn()}
        onLocated={vi.fn()}
      />,
    );

    expect(screen.getByRole('status').textContent).toContain('19 m');
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso de ubicación' }));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
