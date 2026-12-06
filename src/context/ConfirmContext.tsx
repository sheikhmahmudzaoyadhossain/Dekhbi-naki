import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AlertTriangle, HelpCircle, Trash2 } from 'lucide-react';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'default';
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn>(async () => false);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const closeWith = useCallback((result: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setOptions(null);
    resolve?.(result);
  }, []);

  const confirm = useCallback<ConfirmFn>((opts) => {
    // If another dialog was somehow open, resolve it as false
    if (resolverRef.current) {
      resolverRef.current(false);
    }
    setOptions(opts);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  useEffect(() => {
    if (!options) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeWith(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [options, closeWith]);

  const variant = options?.variant ?? 'default';

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}

      {options && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => closeWith(false)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[92vw] max-w-md rounded-2xl border border-white/10 bg-[#12141a]/95 p-5 shadow-2xl backdrop-blur-xl sm:p-6"
          >
            {/* Icon Badge */}
            <div
              className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl ${
                variant === 'danger'
                  ? 'bg-rose-500/15 text-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.2)] ring-1 ring-rose-500/30'
                  : 'bg-amber-500/15 text-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.2)] ring-1 ring-amber-500/30'
              }`}
            >
              {variant === 'danger' ? (
                <Trash2 className="h-5 w-5" />
              ) : variant === 'warning' ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <HelpCircle className="h-5 w-5" />
              )}
            </div>

            {/* Title & Message */}
            <h3 className="text-base font-bold text-white">{options.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              {options.message}
            </p>

            {/* Actions */}
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => closeWith(false)}
                className="min-h-[42px] rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:bg-white/10 hover:text-white"
              >
                {options.cancelText || 'Cancel'}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => closeWith(true)}
                className={`min-h-[42px] rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                  variant === 'danger'
                    ? 'bg-rose-500 text-white shadow-[0_0_20px_rgba(244,63,94,0.35)] hover:bg-rose-400'
                    : 'bg-amber-500 text-black shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:bg-amber-400'
                }`}
              >
                {options.confirmText || (variant === 'danger' ? 'Delete' : 'Confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  return useContext(ConfirmContext);
}
