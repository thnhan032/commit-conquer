import { motion } from "framer-motion";
import { type ReactNode, useEffect, useRef } from "react";

interface ModalProps {
  title: string;
  titleClass?: string;
  /** Omit for modals that need an explicit choice. */
  onClose?: () => void;
  wide?: boolean;
  children: ReactNode;
}

export function Modal({ title, titleClass = "text-slate-100", onClose, wide, children }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => previous?.focus?.();
  }, []);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      onClick={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose?.()}
    >
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        initial={{ scale: 0.95, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className={`max-h-full w-full overflow-y-auto whitespace-normal border-2 border-slate-700 bg-slate-900 p-6 outline-none ${
          wide ? "max-w-5xl" : "max-w-2xl"
        }`}
      >
        <h2 className={`font-pixel text-4xl ${titleClass}`}>{title}</h2>
        {children}
      </motion.div>
    </motion.div>
  );
}
