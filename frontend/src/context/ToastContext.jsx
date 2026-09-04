import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const removeToast = useCallback((id) => {
    // Clear timer if exists
    if (timersRef.current.has(id)) {
      clearTimeout(timersRef.current.get(id));
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearToasts = useCallback(() => {
    // Clear all running timers
    timersRef.current.forEach((timerId) => clearTimeout(timerId));
    timersRef.current.clear();
    setToasts([]);
  }, []);

  const showToast = useCallback((message, type = 'success', duration = 3000) => {
    if (!message) return;

    // Handle object parameter format
    if (typeof message === 'object' && message.message) {
      type = message.type || type || 'success';
      duration = message.duration || duration || 3000;
      message = message.message;
    }

    const id = Date.now() + Math.random().toString(36).substring(2, 9);
    const newToast = { id, message, type, duration };

    // Set auto-dismiss timer
    const timerId = setTimeout(() => {
      removeToast(id);
    }, duration);

    timersRef.current.set(id, timerId);

    // Keep only the most recent toast or list of toasts (max 3)
    setToasts((prev) => [...prev.slice(-2), newToast]);
  }, [removeToast]);

  const getToastIcon = (type) => {
    switch (type) {
      case 'success':
        return <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />;
      case 'error':
        return <XCircle size={18} className="text-rose-400 shrink-0" />;
      case 'warning':
        return <AlertTriangle size={18} className="text-amber-400 shrink-0" />;
      case 'info':
      default:
        return <Info size={18} className="text-cyan-400 shrink-0" />;
    }
  };

  const getToastStyles = (type) => {
    switch (type) {
      case 'success':
        return 'bg-[#0D1C2E]/95 border-emerald-500/80 text-emerald-100 shadow-emerald-950/50';
      case 'error':
        return 'bg-[#1C0D16]/95 border-rose-500/80 text-rose-100 shadow-rose-950/50';
      case 'warning':
        return 'bg-[#1F190B]/95 border-amber-500/80 text-amber-100 shadow-amber-950/50';
      case 'info':
      default:
        return 'bg-[#0B1824]/95 border-cyan-500/80 text-cyan-100 shadow-cyan-950/50';
    }
  };

  return (
    <ToastContext.Provider value={{ showToast, clearToasts, removeToast }}>
      {children}

      {/* Floating Toast Notification Container */}
      <div 
        aria-live="polite"
        className="fixed top-16 right-4 sm:right-8 z-50 flex flex-col gap-2.5 max-w-sm sm:max-w-md w-full pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="alert"
            className={`pointer-events-auto border rounded-2xl p-4 shadow-2xl backdrop-blur-md flex items-start gap-3 transition-all transform animate-in fade-in slide-in-from-top-3 duration-200 ${getToastStyles(t.type)}`}
          >
            {getToastIcon(t.type)}
            <div className="flex-grow min-w-0 text-xs font-semibold leading-relaxed pt-0.5">
              {t.message}
            </div>
            <button
              onClick={() => removeToast(t.id)}
              className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer shrink-0 -mr-1 -mt-1"
              aria-label="Close notification"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    return {
      showToast: (msg) => console.log('Toast:', msg),
      clearToasts: () => {},
      removeToast: () => {}
    };
  }
  return context;
};
