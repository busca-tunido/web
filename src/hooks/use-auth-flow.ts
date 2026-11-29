'use client';

import { useCallback, useMemo, useState } from 'react';
import { useLoginChallenge } from '@/hooks/use-login-challenge';
import { isApiSuccess } from '@/lib/api-response';
import { useAuth } from '@/lib/auth-context';
import { translateApiError } from '@/lib/error-translator';
import type { DetectedUniversityDto, RegisterDto } from '@/lib/types';
import { emailCheckSchema } from '@/lib/validations/auth.schema';
import { authService } from '@/services/auth.service';

export type AuthFlowStep = 'email' | 'password';

export type StudentRegisterPayload = RegisterDto & {
  termsAccepted: true;
};

export type UseAuthFlowOptions = {
  initialEmail?: string;
  onLoginSuccess?: () => void;
  onRegisterSuccess?: () => void;
};

export type UseAuthFlowReturn = {
  email: string;
  password: string;
  step: AuthFlowStep;
  isRegistered: boolean | null;
  isCheckingEmail: boolean;
  isSubmittingLogin: boolean;
  challenge: ReturnType<typeof useLoginChallenge>;
  isRegisterModalOpen: boolean;
  error: string | null;
  isEduEmail: boolean;
  detectedUniversity: DetectedUniversityDto | null;
  setEmail: (email: string) => void;
  setPassword: (password: string) => void;
  setError: (error: string | null) => void;
  setIsRegisterModalOpen: (open: boolean) => void;
  checkEmail: (emailToCheck?: string) => Promise<{ exists: boolean } | null>;
  submitLogin: (event?: React.FormEvent, passwordOverride?: string) => Promise<boolean>;
  registerStudent: (payload: StudentRegisterPayload) => Promise<boolean>;
  resetToEmailStep: () => void;
};

export function isEducationalEmail(email: string): boolean {
  const normalized = email.toLowerCase().trim();
  return (
    normalized.endsWith('.edu') ||
    normalized.endsWith('.edu.cl') ||
    normalized.endsWith('.cl') ||
    normalized.includes('.edu.') ||
    normalized.includes('alumno') ||
    normalized.includes('estudiante') ||
    normalized.includes('est.')
  );
}

export function useAuthFlow(options: UseAuthFlowOptions = {}): UseAuthFlowReturn {
  const { login, setSession } = useAuth();
  const challenge = useLoginChallenge();
  const [email, setEmailState] = useState(options.initialEmail ?? 'estudiante.demo@uchile.cl');
  const [password, setPassword] = useState('Password123!');
  const [step, setStep] = useState<AuthFlowStep>('email');
  const [isRegistered, setIsRegistered] = useState<boolean | null>(null);
  const [isCheckingEmail, setIsCheckingEmail] = useState(false);
  const [isSubmittingLogin, setIsSubmittingLogin] = useState(false);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [detectedUniversity, setDetectedUniversity] = useState<DetectedUniversityDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isEduEmail = useMemo(() => isEducationalEmail(email), [email]);

  const setEmail = useCallback((newEmail: string) => {
    setEmailState(newEmail);
    setError(null);
    setIsRegistered(null);
  }, []);

  const resetToEmailStep = useCallback(() => {
    challenge.reset();
    setStep('email');
    setPassword('');
    setDetectedUniversity(null);
    setError(null);
  }, [challenge]);

  const checkEmail = useCallback(
    async (emailToCheck?: string): Promise<{ exists: boolean } | null> => {
      const targetEmail = (emailToCheck ?? email).trim();
      const validation = emailCheckSchema.safeParse({ email: targetEmail });
      if (!validation.success) {
        const firstError =
          validation.error.issues[0]?.message ?? 'Ingresa un correo institucional válido';
        setError(firstError);
        return null;
      }

      setError(null);
      setIsCheckingEmail(true);

      try {
        const response = await authService.checkEmailExists(targetEmail);
        if (isApiSuccess(response)) {
          const exists = Boolean(response.data.exists);
          const detectedUni = response.data.detectedUniversity ?? null;
          setIsRegistered(exists);
          setDetectedUniversity(detectedUni);

          if (!exists && !detectedUni) {
            setError('Ese correo no es de una universidad registrada.');
            setStep('email');
            setIsRegisterModalOpen(false);
            return { exists: false };
          }

          if (exists) {
            setStep('password');
            setIsRegisterModalOpen(false);
          } else {
            setStep('email');
            setIsRegisterModalOpen(true);
          }
          return { exists };
        }

        setError(response.message ?? 'Error de conexión con el servidor. Reintentar.');
        return null;
      } catch {
        setError('Error de conexión con el servidor. Reintentar.');
        return null;
      } finally {
        setIsCheckingEmail(false);
      }
    },
    [email],
  );

  const submitLogin = useCallback(
    async (event?: React.FormEvent, passwordOverride?: string): Promise<boolean> => {
      if (event) {
        event.preventDefault();
      }
      setError(null);
      if (challenge.required && !challenge.token) return false;
      setIsSubmittingLogin(true);

      try {
        await login(email.trim(), passwordOverride ?? password, challenge.token || undefined);
        challenge.reset();
        options.onLoginSuccess?.();
        return true;
      } catch (err: unknown) {
        challenge.handleFailure(err);
        setError(translateApiError(err, 'Error al autenticar. Verifica las credenciales.'));
        return false;
      } finally {
        setIsSubmittingLogin(false);
      }
    },
    [challenge, email, password, login, options],
  );

  const registerStudent = useCallback(
    async (payload: StudentRegisterPayload): Promise<boolean> => {
      setError(null);
      try {
        const response = await authService.registerUser({
          email: payload.email.trim(),
          password: payload.password,
          firstName: payload.firstName.trim(),
          lastName: payload.lastName.trim(),
          universityId: payload.universityId,
          phone: payload.phone?.trim(),
          role: 'STUDENT',
        });

        if (isApiSuccess(response)) {
          if (response.data?.user) {
            setSession?.(response.data.user, response.data.token);
          }
          try {
            await login(payload.email.trim(), payload.password);
          } catch {}

          setIsRegisterModalOpen(false);
          options.onRegisterSuccess?.();
          return true;
        }

        if (response.statusCode === 409) {
          setError('Este correo ya ha sido registrado');
          return false;
        }

        setError(response.message ?? 'Error de conexión con el servidor. Reintentar.');
        return false;
      } catch {
        setError('Error de conexión con el servidor. Reintentar.');
        return false;
      }
    },
    [login, options, setSession],
  );

  return {
    email,
    password,
    step,
    isRegistered,
    isCheckingEmail,
    isSubmittingLogin,
    challenge,
    isRegisterModalOpen,
    error,
    isEduEmail,
    detectedUniversity,
    setEmail,
    setPassword,
    setError,
    setIsRegisterModalOpen,
    checkEmail,
    submitLogin,
    registerStudent,
    resetToEmailStep,
  };
}
