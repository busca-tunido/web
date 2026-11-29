'use client';

import { AnimatePresence, m } from 'motion/react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AuthScreen } from '@/components/auth/auth-screen';

export type AuthModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

export function AuthModal({ isOpen, onClose }: AuthModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <m.div
          id="auth-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Autenticación"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[100] h-dvh w-full overflow-hidden overscroll-contain bg-background/95 backdrop-blur-md flex flex-col"
        >
          <AuthScreen isModal onClose={onClose} onSuccess={onClose} />
        </m.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
