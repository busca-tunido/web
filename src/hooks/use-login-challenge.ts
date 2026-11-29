'use client';

import { useState } from 'react';
import { isLoginError } from '@/lib/api-response';

export function useLoginChallenge() {
  const [required, setRequired] = useState(false);
  const [token, setToken] = useState('');
  const [attempt, setAttempt] = useState(0);

  function reset() {
    setRequired(false);
    setToken('');
    setAttempt((previous) => previous + 1);
  }

  function handleFailure(error: unknown) {
    if (isLoginError(error) && error.requiresCaptcha) setRequired(true);
    setToken('');
    setAttempt((previous) => previous + 1);
  }

  return { required, token, setToken, attempt, reset, handleFailure };
}
