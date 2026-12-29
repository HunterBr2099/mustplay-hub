import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { MOTION, useExitPresence } from '../lib/motion';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  ariaLabel?: string;
  cardClassName?: string;
  cardStyle?: CSSProperties;
  closeOnBackdrop?: boolean;
  children: ReactNode;
}

/**
 * Diálogo acessível baseado em <dialog> nativo (Escape, focus trap, backdrop,
 * saída animada suave e restauração automática do foco ao elemento de origem).
 */
export function Modal({
  open,
  onClose,
  labelledBy,
  ariaLabel,
  cardClassName = 'modal-card',
  cardStyle,
  closeOnBackdrop = true,
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const retainedChildrenRef = useRef<ReactNode>(null);
  const { mounted, state } = useExitPresence(open, MOTION.modalExit);

  if (open) {
    retainedChildrenRef.current = children;
  } else if (!mounted) {
    retainedChildrenRef.current = null;
  }

  useEffect(() => {
    if (!mounted) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      try {
        dialog.showModal();
      } catch {
        // Fallback seguro caso showModal não seja suportado no ambiente
        dialog.setAttribute('open', '');
      }
    }
    return () => {
      if (dialog?.open) {
        try {
          dialog.close();
        } catch {
          dialog.removeAttribute('open');
        }
      }
      const prev = previousFocusRef.current;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [mounted]);

  if (!mounted) return null;

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      data-state={state}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : ariaLabel}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className={cardClassName} style={cardStyle}>
        {open ? children : retainedChildrenRef.current}
      </div>
    </dialog>
  );
}
