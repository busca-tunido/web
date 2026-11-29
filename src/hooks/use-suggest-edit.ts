'use client';

import { useCallback, useState } from 'react';
import { isApiSuccess } from '@/lib/api-response';
import type { CreateProposalDto } from '@/lib/types';
import { editProposalSchema } from '@/lib/validations/pensions.schema';
import { submitPensionProposal } from '@/services/proposals.service';

export function useSuggestEdit(pensionId: string) {
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<boolean>(false);

  const submitProposal = useCallback(
    async (
      submissionNotes: string,
      proposedChanges: CreateProposalDto['proposedChanges'],
    ): Promise<boolean> => {
      const parsed = editProposalSchema.safeParse({
        type: 'FULL_UPDATE',
        proposedChanges,
        submissionNotes,
      });
      if (!parsed.success) {
        setErrorMessage(
          parsed.error.issues[0]?.message ?? 'Revisa los cambios que quieres sugerir.',
        );
        return false;
      }

      setIsSubmitting(true);
      setErrorMessage(null);

      try {
        const res = await submitPensionProposal(pensionId, parsed.data);

        if (isApiSuccess(res)) {
          setSuccessBanner(true);
          return true;
        }

        setErrorMessage(res.message || 'Error al enviar la sugerencia.');
        return false;
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Error inesperado al enviar la sugerencia.',
        );
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [pensionId],
  );

  const resetState = useCallback(() => {
    setIsSubmitting(false);
    setErrorMessage(null);
    setSuccessBanner(false);
  }, []);

  return {
    isSubmitting,
    errorMessage,
    successBanner,
    submitProposal,
    resetState,
  };
}
