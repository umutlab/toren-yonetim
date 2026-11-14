import { useEffect, useRef, type ReactNode } from 'react';
import { X } from '@phosphor-icons/react';

type Variant = 'primary' | 'quiet' | 'ghost' | 'danger' | 'amber';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-yayin text-gece hover:bg-[#4ADE80] font-semibold',
  quiet: 'bg-perde text-isik hover:bg-[#334155] border border-cizgi/60',
  ghost: 'text-toz hover:text-isik hover:bg-perde',
  danger: 'bg-tehlike text-gece hover:bg-[#F87171] font-semibold',
  amber: 'bg-amber text-gece hover:bg-[#FBBF24] font-semibold',
};

export function btn(variant: Variant = 'quiet', extra = '') {
  // Ek sınıf yazı boyutu veriyorsa varsayılan boyut eklenmez (Tailwind çakışmasını önler)
  const size = /(^|\s)text-(xs|sm|base|lg|\d?xl|\[)/.test(extra) ? '' : 'text-[15px]';
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-4 ${size} transition-colors duration-150 disabled:opacity-40 ${VARIANT[variant]} ${extra}`;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-current/30 px-1.5 py-px font-govde text-xs opacity-70">{children}</kbd>;
}

/** Erişilebilir iletişim kutusu: odak hapsi, Esc ile kapanır, kapanınca odağı geri verir. */
export function Modal({ title, onClose, children, wide, backdropCloses = true }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; backdropCloses?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const root = ref.current!;
    const focusables = () => Array.from(root.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(e => !e.hasAttribute('disabled'));
    (focusables()[1] ?? focusables()[0])?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab') {
        const f = focusables(); if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    root.addEventListener('keydown', onKey);
    return () => { root.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onMouseDown={e => { if (backdropCloses && e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="modal-baslik" className={`max-h-[90vh] w-full overflow-auto rounded-2xl border border-cizgi/70 bg-kursu p-6 shadow-2xl ${wide ? 'max-w-4xl' : 'max-w-md'}`}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id="modal-baslik" className="text-xl font-semibold">{title}</h2>
          <button className={btn('ghost', 'min-w-11 px-0')} onClick={onClose} aria-label="Kapat"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Confirm({ title, message, confirmLabel, onConfirm, onClose }: { title: string; message: ReactNode; confirmLabel: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="text-toz">{message}</div>
      <div className="mt-6 flex justify-end gap-3">
        <button className={btn('quiet')} onClick={onClose}>Vazgeç</button>
        <button className={btn('danger')} onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-toz">{label}</label>
      {children}
      {hint && <p className="text-[13px] text-toz/90">{hint}</p>}
    </div>
  );
}

export const inputCls = 'min-h-11 w-full rounded-[10px] border border-cizgi bg-gece px-3 text-isik placeholder:text-toz/60 focus:border-secili focus:outline-none';
