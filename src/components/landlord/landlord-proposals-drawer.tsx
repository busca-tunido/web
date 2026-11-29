'use client';

import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ProposalPreviewComparisonModal } from '@/components/landlord/proposal-preview-comparison-modal';
import { ProposalRejectionDialog } from '@/components/landlord/proposal-rejection-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  ResponsiveModal,
  ResponsiveModalContent,
  ResponsiveModalDescription,
  ResponsiveModalHeader,
  ResponsiveModalTitle,
} from '@/components/ui/responsive-modal';
import { ProposalsListSkeleton } from '@/components/ui/skeletons/landlord-pension-skeleton';
import { useOptionalLandlord } from '@/contexts/landlord-context';
import { isApiSuccess } from '@/lib/api-response';
import { formatChileDate } from '@/lib/format-utils';
import type { PensionDetailDto, ProposalDto } from '@/lib/types';
import { pensionsService } from '@/services/pensions.service';
import { proposalsService } from '@/services/proposals.service';

export type LandlordProposalsDrawerProps = {
  isOpen: boolean;
  onClose: () => void;
  pensionId: string;
  onProposalReviewed?: () => void;
};

const FIELD_LABELS: Record<string, string> = {
  baseMonthlyPrice: 'Precio mensual',
  monthlyPrice: 'Precio mensual',
  priceMonthlyClp: 'Precio mensual',
  deposit: 'Garantía requerida',
  depositClp: 'Garantía requerida',
  waterIncluded: 'Agua potable incluida',
  electricityIncluded: 'Electricidad incluida',
  gasIncluded: 'Gas incluido',
  internetIncluded: 'Internet / WiFi incluido',
  curfewTime: 'Horario límite / Llegada',
  curfewText: 'Horario límite / Llegada',
  guestsAllowed: 'Visitas permitidas',
  petsAllowed: 'Mascotas permitidas',
  smokingAllowed: 'Permite fumar',
  title: 'Título de la pensión',
  description: 'Descripción',
  address: 'Dirección',
  neighborhood: 'Barrio / Comuna',
  city: 'Ciudad',
  amenitiesToAdd: 'Servicios a incorporar',
  amenitiesToRemove: 'Servicios a remover',
};

const AMENITY_LABELS: Record<string, string> = {
  'wifi-alta-velocidad': 'WiFi Alta Velocidad',
  'cocina-equipada': 'Cocina Equipada',
  'lavadora-secadora': 'Lavandería (lavadora y secadora)',
  lavanderia: 'Lavandería',
  'sala-estudio-cowork': 'Sala de Estudio y Cowork',
  'sala-estudio': 'Sala de Estudio',
  'bano-privado': 'Baño Privado',
  calefaccion: 'Calefacción',
  'agua-caliente': 'Agua Caliente',
  'luz-incluida': 'Luz Incluida',
  'gas-incluido': 'Gas Incluido',
  'camaras-seguridad': 'Cámaras de Seguridad',
  'conserjeria-24-7': 'Conserjería 24/7',
  'cerradura-digital': 'Cerradura Digital',
};

function getAmenityLabel(slug: string): string {
  return AMENITY_LABELS[slug] ?? slug;
}

function formatValue(key: string, val: unknown): string {
  if (val === null || val === undefined) return 'No especificado';
  if (typeof val === 'boolean') return val ? 'Sí' : 'No';
  if (typeof val === 'number') {
    const lowerKey = key.toLowerCase();
    if (
      lowerKey.includes('price') ||
      lowerKey.includes('deposit') ||
      lowerKey.includes('precio') ||
      lowerKey.includes('garantia')
    ) {
      return new Intl.NumberFormat('es-CL', {
        style: 'currency',
        currency: 'CLP',
        maximumFractionDigits: 0,
      }).format(val);
    }
    return String(val);
  }
  if (Array.isArray(val)) {
    return val.map((item) => getAmenityLabel(String(item))).join(', ');
  }
  return String(val);
}

function getCurrentValue(key: string, pension: PensionDetailDto | null): unknown {
  if (!pension) return undefined;
  switch (key) {
    case 'baseMonthlyPrice':
    case 'monthlyPrice':
    case 'priceMonthlyClp':
      return pension.baseMonthlyPrice;
    case 'deposit':
    case 'depositClp':
      return pension.deposit;
    case 'waterIncluded':
      return pension.waterIncluded;
    case 'electricityIncluded':
      return pension.electricityIncluded;
    case 'gasIncluded':
      return pension.gasIncluded;
    case 'internetIncluded':
      return pension.internetIncluded;
    case 'curfewTime':
    case 'curfewText':
      return pension.curfewTime;
    case 'guestsAllowed':
      return pension.guestsAllowed;
    case 'petsAllowed':
      return pension.petsAllowed;
    case 'smokingAllowed':
      return pension.smokingAllowed;
    case 'title':
      return pension.title;
    case 'description':
      return pension.description;
    case 'address':
      return pension.address;
    case 'neighborhood':
      return pension.neighborhood;
    case 'city':
      return pension.city;
    default:
      return (pension as Record<string, unknown>)[key];
  }
}

function formatDate(dateString: string): string {
  return formatChileDate(dateString, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function LandlordProposalsDrawer({
  isOpen,
  onClose,
  pensionId,
  onProposalReviewed,
}: LandlordProposalsDrawerProps) {
  const landlordContext = useOptionalLandlord();
  const cachedPension = landlordContext?.pensions.find((p) => p.id === pensionId) ?? null;

  const [proposals, setProposals] = useState<ProposalDto[]>([]);
  const [pension, setPension] = useState<PensionDetailDto | null>(cachedPension);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());
  const [previewProposal, setPreviewProposal] = useState<ProposalDto | null>(null);
  const [rejectionId, setRejectionId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!pensionId) return;
    setIsLoading(true);
    setFetchError(null);
    setActionError(null);

    if (cachedPension) {
      setPension(cachedPension);
      const proposalsRes = await proposalsService.fetchPensionProposals(pensionId, 'PENDING');
      if (isApiSuccess(proposalsRes)) {
        setProposals(proposalsRes.data);
      } else {
        setFetchError(proposalsRes.message ?? 'Error al cargar las sugerencias de la pensión.');
      }
      setIsLoading(false);
      return;
    }

    const [proposalsRes, pensionRes] = await Promise.all([
      proposalsService.fetchPensionProposals(pensionId, 'PENDING'),
      pensionsService.fetchPensionDetail(pensionId),
    ]);

    if (isApiSuccess(proposalsRes)) {
      setProposals(proposalsRes.data);
    } else {
      setFetchError(proposalsRes.message ?? 'Error al cargar las sugerencias de la pensión.');
    }

    if (isApiSuccess(pensionRes)) {
      setPension(pensionRes.data);
    }

    setIsLoading(false);
  }, [pensionId, cachedPension]);

  useEffect(() => {
    if (isOpen && pensionId) {
      loadData();
    }
  }, [isOpen, pensionId, loadData]);

  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = setTimeout(() => setFeedbackMessage(null), 4500);
    return () => clearTimeout(timer);
  }, [feedbackMessage]);

  const handleApprove = async (proposalId: string) => {
    setProcessingIds((prev) => new Set(prev).add(proposalId));
    setActionError(null);

    try {
      const response = await proposalsService.approveProposal(proposalId);
      if (isApiSuccess(response)) {
        setProposals((prev) => prev.filter((item) => item.id !== proposalId));
        setFeedbackMessage('Sugerencia aprobada exitosamente.');
        onProposalReviewed?.();
      } else {
        setActionError(response.message);
      }
    } catch {
      setActionError('No se pudo aprobar la sugerencia. Inténtalo nuevamente.');
    } finally {
      setProcessingIds((prev) => {
        const updated = new Set(prev);
        updated.delete(proposalId);
        return updated;
      });
    }
  };

  const pendingCount = proposals.length;

  return (
    <>
      <ResponsiveModal open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <ResponsiveModalContent
          id="landlord-proposals-drawer"
          showClose={false}
          className="max-w-lg md:max-w-2xl md:max-h-[84vh] mx-auto md:rounded-3xl bg-card border-border text-foreground flex flex-col overflow-hidden"
        >
          <ResponsiveModalHeader className="text-left px-5 py-4 border-b border-border/60 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <ResponsiveModalTitle className="text-base sm:text-lg font-bold text-foreground">
                  Sugerencias de la Comunidad
                </ResponsiveModalTitle>
                {pendingCount > 0 && (
                  <Badge
                    variant="outline"
                    className="border-primary/40 bg-primary/10 text-primary text-[11px] font-semibold shrink-0"
                  >
                    {pendingCount} {pendingCount === 1 ? 'pendiente' : 'pendientes'}
                  </Badge>
                )}
              </div>
            </div>
            <ResponsiveModalDescription className="text-xs text-muted-foreground mt-0.5">
              Revisa y aprueba mejoras propuestas por estudiantes que conocen tu alojamiento
            </ResponsiveModalDescription>
          </ResponsiveModalHeader>

          <div className="overflow-y-auto scrollbar-subtle flex-1 min-h-0 px-5 py-4 pb-6 space-y-4">
            {feedbackMessage && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex items-center gap-2 text-emerald-600 dark:text-emerald-400 animate-in fade-in text-xs font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{feedbackMessage}</span>
              </div>
            )}

            {actionError && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 flex items-start gap-2 text-destructive animate-in fade-in">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <p className="text-xs font-medium flex-1">{actionError}</p>
              </div>
            )}

            {isLoading ? (
              <ProposalsListSkeleton count={2} />
            ) : fetchError ? (
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center space-y-3">
                <AlertCircle className="h-8 w-8 text-destructive" />
                <p className="text-xs text-muted-foreground">{fetchError}</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={loadData}
                  className="min-h-[48px] px-4 text-xs font-semibold"
                >
                  <RefreshCw className="h-4 w-4 mr-1.5" />
                  Reintentar
                </Button>
              </div>
            ) : proposals.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mb-4">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h3 className="text-base font-bold text-foreground">¡Tu ficha está al día!</h3>
                <p className="text-xs text-muted-foreground mt-1 max-w-xs leading-relaxed">
                  No hay sugerencias de la comunidad pendientes de revisión para este alojamiento.
                </p>
              </div>
            ) : (
              proposals.map((proposal) => {
                const isProcessing = processingIds.has(proposal.id);
                const changesEntries = Object.entries(proposal.proposedChanges ?? {});

                return (
                  <Card
                    key={proposal.id}
                    className="border-border/80 bg-card shadow-xs overflow-hidden"
                  >
                    <CardHeader className="p-3.5 pb-2">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <div className="flex items-center gap-1.5 font-medium">
                          <User className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Estudiante de la comunidad</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{formatDate(proposal.createdAt)}</span>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="p-3.5 pt-0 space-y-3">
                      {proposal.submissionNotes && (
                        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 flex items-start gap-2.5">
                          <MessageSquare className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                          <div className="flex-1 text-xs">
                            <span className="font-semibold text-foreground block mb-0.5">
                              Motivo de la sugerencia:
                            </span>
                            <p className="text-muted-foreground leading-relaxed text-pretty max-w-prose">
                              "{proposal.submissionNotes}"
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                          Comparativa de Cambios
                        </span>

                        {changesEntries.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            Sin modificaciones directas en campos catalogados.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {changesEntries.map(([key, val]) => {
                              if (
                                key === 'amenitiesToAdd' &&
                                Array.isArray(val) &&
                                val.length > 0
                              ) {
                                return (
                                  <div
                                    key={key}
                                    className="rounded-xl border border-border/60 bg-muted/20 p-2.5 space-y-1.5"
                                  >
                                    <span className="text-[11px] font-semibold text-muted-foreground block">
                                      Servicios a incorporar:
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {val.map((amenitySlug) => (
                                        <span
                                          key={String(amenitySlug)}
                                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400"
                                        >
                                          <Plus className="h-3 w-3" />
                                          {getAmenityLabel(String(amenitySlug))}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                );
                              }

                              if (
                                key === 'amenitiesToRemove' &&
                                Array.isArray(val) &&
                                val.length > 0
                              ) {
                                return (
                                  <div
                                    key={key}
                                    className="rounded-xl border border-border/60 bg-muted/20 p-2.5 space-y-1.5"
                                  >
                                    <span className="text-[11px] font-semibold text-muted-foreground block">
                                      Servicios a remover:
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {val.map((amenitySlug) => (
                                        <span
                                          key={String(amenitySlug)}
                                          className="inline-flex items-center gap-1 rounded-lg bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive line-through"
                                        >
                                          <X className="h-3 w-3" />
                                          {getAmenityLabel(String(amenitySlug))}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                );
                              }

                              const currentVal = getCurrentValue(key, pension);
                              const hasCurrentVal = currentVal !== undefined && currentVal !== null;

                              return (
                                <div
                                  key={key}
                                  className="rounded-xl border border-border/60 bg-muted/20 p-2.5 space-y-1"
                                >
                                  <span className="text-[11px] font-semibold text-muted-foreground block">
                                    {FIELD_LABELS[key] ?? key}
                                  </span>
                                  <div className="flex items-center gap-2 text-xs flex-wrap">
                                    {hasCurrentVal ? (
                                      <>
                                        <span className="inline-flex items-center rounded-md bg-destructive/10 px-2 py-0.5 text-destructive font-medium line-through">
                                          {formatValue(key, currentVal)}
                                        </span>
                                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                        <span className="inline-flex items-center rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                                          {formatValue(key, val)}
                                        </span>
                                      </>
                                    ) : (
                                      <span className="inline-flex items-center rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                                        {formatValue(key, val)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setPreviewProposal(proposal)}
                        className="w-full min-h-[40px] h-auto py-2 px-3 whitespace-normal text-center leading-tight text-xs font-semibold text-foreground border-border/80 hover:bg-secondary cursor-pointer"
                      >
                        <Eye className="h-4 w-4 mr-1.5 shrink-0 text-muted-foreground" />
                        <span>Comparar Vistas Previas (Antes y Después)</span>
                      </Button>

                      <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-border/60">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={isProcessing}
                          onClick={() => setRejectionId(proposal.id)}
                          className="flex-1 min-h-[48px] h-auto py-2 px-3 whitespace-normal text-center leading-tight border-border text-destructive hover:bg-destructive/10 hover:text-destructive text-xs font-semibold cursor-pointer"
                        >
                          {isProcessing ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-1.5 shrink-0" />
                          ) : (
                            <X className="h-4 w-4 mr-1.5 shrink-0" />
                          )}
                          <span>Descartar</span>
                        </Button>
                        <Button
                          type="button"
                          variant="default"
                          disabled={isProcessing}
                          onClick={() => handleApprove(proposal.id)}
                          className="flex-1 min-h-[48px] h-auto py-2 px-3 whitespace-normal text-center leading-tight bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                        >
                          {isProcessing ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-1.5 shrink-0" />
                          ) : (
                            <Check className="h-4 w-4 mr-1.5 shrink-0" />
                          )}
                          <span>Aprobar Sugerencia</span>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </ResponsiveModalContent>
      </ResponsiveModal>

      {previewProposal && (
        <ProposalPreviewComparisonModal
          isOpen={Boolean(previewProposal)}
          onClose={() => setPreviewProposal(null)}
          pension={pension}
          proposal={previewProposal}
          onApprove={handleApprove}
          onReject={async (id) => setRejectionId(id)}
          isProcessing={processingIds.has(previewProposal.id)}
        />
      )}
      {rejectionId && (
        <ProposalRejectionDialog
          proposalId={rejectionId}
          onClose={() => setRejectionId(null)}
          onRejected={(id) => {
            setProposals((prev) => prev.filter((proposal) => proposal.id !== id));
            setActionError(null);
            setFeedbackMessage('Sugerencia descartada.');
            onProposalReviewed?.();
          }}
        />
      )}
    </>
  );
}
