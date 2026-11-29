'use client';

import { type FormEvent, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  ResponsiveModal,
  ResponsiveModalContent,
  ResponsiveModalDescription,
  ResponsiveModalFooter,
  ResponsiveModalHeader,
  ResponsiveModalTitle,
} from '@/components/ui/responsive-modal';
import { isApiSuccess } from '@/lib/api-response';
import { proposalsService } from '@/services/proposals.service';

type ProposalRejectionDialogProps = {
  proposalId: string;
  onClose: () => void;
  onRejected: (proposalId: string) => void;
};

export function ProposalRejectionDialog({
  proposalId,
  onClose,
  onRejected,
}: ProposalRejectionDialogProps) {
  const noteId = useId();
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!note.trim() || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const response = await proposalsService.rejectProposal(proposalId, note);
      if (!isApiSuccess(response)) {
        setError(response.message);
        return;
      }
      onRejected(proposalId);
      onClose();
    } catch {
      setError('No se pudo rechazar la sugerencia. Inténtalo nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <ResponsiveModal
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <ResponsiveModalContent showClose={false} className="p-4 sm:max-w-md">
        <ResponsiveModalHeader>
          <ResponsiveModalTitle>Rechazar sugerencia</ResponsiveModalTitle>
          <ResponsiveModalDescription>
            Escribe el motivo para guardar la decisión.
          </ResponsiveModalDescription>
        </ResponsiveModalHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor={noteId} className="text-sm font-medium">
              Motivo del rechazo
            </label>
            <textarea
              id={noteId}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={1000}
              required
              disabled={isSubmitting}
              className="block min-h-28 w-full rounded-lg border border-border bg-background p-3 text-sm"
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <ResponsiveModalFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-12"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!note.trim() || isSubmitting}
              className="min-h-12"
            >
              {isSubmitting ? 'Rechazando…' : 'Rechazar sugerencia'}
            </Button>
          </ResponsiveModalFooter>
        </form>
      </ResponsiveModalContent>
    </ResponsiveModal>
  );
}
