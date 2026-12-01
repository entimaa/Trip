import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

/**
 * App-wide toasts and confirmation dialogs.
 *   const { toast, confirm } = useUI();
 *   toast.success('Saved');
 *   const ok = await confirm({ title, message, confirmLabel, danger, input: { label, placeholder } });
 * When `input` is given, confirm() resolves to the typed text (or null when cancelled).
 */
const UIContext = createContext(null);
const icons = { success: CheckCircle2, error: XCircle, info: Info, warning: AlertTriangle };

export function UIProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [inputValue, setInputValue] = useState('');
  const resolver = useRef(null);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((item) => item.id !== id)), []);
  const push = useCallback(
    (type, message, duration = 4200) => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((list) => [...list.slice(-3), { id, type, message }]);
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss]
  );

  const toast = useMemo(
    () => ({
      success: (m) => push('success', m),
      error: (m) => push('error', m, 6000),
      info: (m) => push('info', m),
      warning: (m) => push('warning', m, 6000)
    }),
    [push]
  );

  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        resolver.current = resolve;
        setInputValue(options?.input?.defaultValue || '');
        setDialog(options || {});
      }),
    []
  );

  const close = (result) => {
    const resolve = resolver.current;
    resolver.current = null;
    setDialog(null);
    resolve?.(result);
  };

  const submitDialog = (event) => {
    event.preventDefault();
    if (dialog?.input) {
      if (dialog.input.required && inputValue.trim().length < (dialog.input.minLength || 1)) return;
      close(inputValue.trim());
    } else close(true);
  };

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);

  return (
    <UIContext.Provider value={value}>
      {children}
      <div className="toastStack" role="status" aria-live="polite">
        <AnimatePresence>
          {toasts.map((item) => {
            const Icon = icons[item.type] || Info;
            return (
              <motion.div
                key={item.id}
                className={`toast toast-${item.type}`}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 40 }}
              >
                <Icon size={20} />
                <span>{item.message}</span>
                <button type="button" aria-label="Dismiss" onClick={() => dismiss(item.id)}>
                  <X size={16} />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {dialog && (
          <motion.div
            className="confirmBackdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => e.target === e.currentTarget && close(dialog.input ? null : false)}
          >
            <motion.form
              className="confirmCard"
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-title"
              onSubmit={submitDialog}
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10 }}
            >
              <div className={`confirmIcon ${dialog.danger ? 'danger' : ''}`}>
                {dialog.danger ? <AlertTriangle /> : <Info />}
              </div>
              <h3 id="confirm-title">{dialog.title || 'Are you sure?'}</h3>
              {dialog.message && <p className="confirmMessage">{dialog.message}</p>}
              {dialog.input && (
                <label className="confirmInput">
                  <span>{dialog.input.label}</span>
                  <textarea
                    autoFocus
                    rows={3}
                    value={inputValue}
                    placeholder={dialog.input.placeholder || ''}
                    onChange={(e) => setInputValue(e.target.value)}
                  />
                  {dialog.input.required && (
                    <small>
                      Required{dialog.input.minLength ? ` · at least ${dialog.input.minLength} characters` : ''}
                    </small>
                  )}
                </label>
              )}
              <div className="confirmActions">
                <button type="button" className="outlineBtn" onClick={() => close(dialog.input ? null : false)}>
                  {dialog.cancelLabel || 'Cancel'}
                </button>
                <button
                  type="submit"
                  autoFocus={!dialog.input}
                  className={dialog.danger ? 'dangerBtn' : 'goldBtn'}
                  disabled={
                    Boolean(dialog.input?.required) && inputValue.trim().length < (dialog.input?.minLength || 1)
                  }
                >
                  {dialog.confirmLabel || 'Confirm'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </UIContext.Provider>
  );
}

export function useUI() {
  const context = useContext(UIContext);
  if (!context) throw new Error('useUI must be used inside UIProvider');
  return context;
}
