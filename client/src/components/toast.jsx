import { useCallback, useMemo, useRef, useState } from "react";
import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { ApiError, errorMessage } from "@/api/client";
import { ToastContext } from "./toast-context.js";
import { cn } from "cn";

const VARIANT_STYLES = {
  default: "border-border",
  success: "border-emerald-500/60",
  error: "border-destructive/60",
  warning: "border-amber-500/60",
};

const VARIANT_ICONS = {
  default: null,
  success: CheckCircle2,
  error: CircleAlert,
  warning: CircleAlert,
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toastItem) => toastItem.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, description, variant = "default" }) => {
      const id = nextId.current;
      nextId.current += 1;
      setToasts((current) => [...current, { id, title, description, variant }]);
      setTimeout(() => dismiss(id), 5000);
      return id;
    },
    [dismiss]
  );

  const success = useCallback(
    (title, description) => toast({ title, description, variant: "success" }),
    [toast]
  );

  const failure = useCallback(
    (error, title = "Something went wrong.") => {
      const message = error instanceof ApiError || typeof error === "string"
        ? errorMessage(error)
        : errorMessage(error, title);
      toast({ title: message, variant: "error" });
    },
    [toast]
  );

  const value = useMemo(
    () => ({ toast, success, error: failure, dismiss }),
    [toast, success, failure, dismiss]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed top-4 right-4 z-100 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
      >
        {toasts.map((item) => {
          const Icon = VARIANT_ICONS[item.variant];
          return (
            <div
              key={item.id}
              role="status"
              className={cn(
                "pointer-events-auto flex items-start gap-2 rounded-xl border bg-card p-3 shadow-lg",
                VARIANT_STYLES[item.variant] ?? VARIANT_STYLES.default
              )}
            >
              {Icon ? (
                <Icon
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    item.variant === "success" && "text-emerald-600",
                    item.variant === "error" && "text-destructive",
                    item.variant === "warning" && "text-amber-600"
                  )}
                />
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium break-words">{item.title}</p>
                {item.description ? (
                  <p className="mt-0.5 text-xs text-muted-foreground break-words">
                    {item.description}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(item.id)}
                className="rounded-md p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
