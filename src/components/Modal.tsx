import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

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
 * Diálogo acessível baseado em <dialog> nativo (Escape, focus trap, backdrop e
 * restauração automática do foco ao elemento que abriu a janela).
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

  useEffect(() => {
    if (!open) return;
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
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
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
        {children}
      </div>
    </dialog>
  );
}
