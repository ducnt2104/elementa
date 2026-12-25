// src/components/ui/ModalPortal.tsx
// Accessible Portal Modal Wrapper ensuring consistent z-50 backdrop blur and high-contrast slate-900 surface.

import React, { useEffect } from 'react';
import ReactDOM from 'react-dom';

export interface ModalPortalProps {
  isOpen: boolean;
  onClose?: () => void;
  ariaLabel: string;
  maxWidthClass?: string;
  closeOnBackdrop?: boolean;
  zIndexClass?: string;
  children: React.ReactNode;
}

export const ModalPortal: React.FC<ModalPortalProps> = ({
  isOpen,
  onClose,
  ariaLabel,
  maxWidthClass = 'max-w-lg',
  closeOnBackdrop = true,
  zIndexClass = 'z-50',
  children,
}) => {
  useEffect(() => {
    if (!isOpen || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return ReactDOM.createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto animate-fadeIn`}
      onClick={(e) => {
        if (closeOnBackdrop && onClose && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`relative w-full ${maxWidthClass} bg-slate-900 border border-slate-700 text-slate-100 rounded-2xl shadow-2xl overflow-hidden my-auto`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
};
