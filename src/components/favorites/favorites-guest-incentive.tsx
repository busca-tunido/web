'use client';

import { Bell, Heart, Phone, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export type FavoritesGuestIncentiveProps = {
  onOpenAuth: () => void;
};

export function FavoritesGuestIncentive({ onOpenAuth }: FavoritesGuestIncentiveProps) {
  return (
    <div
      id="favorites-guest-incentive"
      className="flex flex-col items-center justify-center px-4 py-8 sm:py-16 max-w-md mx-auto text-center"
    >
      <div className="relative mb-5">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/10 text-primary border border-primary/20 shadow-inner">
          <Heart className="h-8 w-8 fill-primary/20 text-primary" />
        </div>
      </div>

      <h2 className="text-xl font-bold text-foreground sm:text-2xl mb-2 text-balance">
        Guarda y compara tus pensiones favoritas
      </h2>

      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mb-6 max-w-sm text-pretty">
        Inicia sesión con tu correo universitario para guardar residencias estudiantiles, hacer
        seguimiento a sus cupos y comparar opciones antes de postular.
      </p>

      <Card className="w-full border-border bg-card/60 shadow-sm mb-6 text-left">
        <CardContent className="p-4 space-y-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2.5">
            <RefreshCw className="h-4 w-4 text-primary shrink-0" />
            <span className="text-foreground font-medium">Sincronización multidispositivo</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Bell className="h-4 w-4 text-primary shrink-0" />
            <span className="text-foreground font-medium">Alertas de disponibilidad y precios</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Phone className="h-4 w-4 text-primary shrink-0" />
            <span className="text-foreground font-medium">Acceso rápido a contacto de dueños</span>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col sm:flex-row gap-3 w-full">
        <Button
          id="btn-favorites-guest-login"
          type="button"
          onClick={onOpenAuth}
          className="w-full sm:flex-1 min-h-12 h-auto py-3 text-sm font-semibold bg-primary text-primary-foreground hover:opacity-90 shadow active:scale-[0.98] transition cursor-pointer"
        >
          Iniciar sesión o registrarme
        </Button>
      </div>
    </div>
  );
}
