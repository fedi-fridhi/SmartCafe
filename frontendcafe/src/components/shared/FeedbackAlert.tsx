import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from "lucide-react";
import type { ReactNode } from "react";

const variants = {
  error: {
    icon: AlertCircle,
    title: "Une erreur est survenue",
    style: "border-[#efb6b6] bg-[#fff1f1] text-[#8b2020]",
  },
  success: {
    icon: CheckCircle2,
    title: "Opération réussie",
    style: "border-[#b4d8bc] bg-[#effaf1] text-[#205a33]",
  },
  warning: {
    icon: AlertTriangle,
    title: "Attention",
    style: "border-[#ebc795] bg-[#fff6e8] text-[#82480e]",
  },
  info: { icon: Info, title: "Information", style: "border-[#b6d2ef] bg-[#eef6ff] text-[#204c79]" },
};
export function FeedbackAlert({
  message,
  kind = "error",
  title,
  onClose,
  children,
}: {
  message: string;
  kind?: keyof typeof variants;
  title?: string;
  onClose?: () => void;
  children?: ReactNode;
}) {
  const variant = variants[kind];
  const Icon = variant.icon;
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      aria-atomic="true"
      className={`sc-feedback flex min-w-0 items-start gap-3 rounded-xl border p-4 ${variant.style}`}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title ?? variant.title}</p>
        <p className="mt-1 break-words text-sm leading-relaxed">{message}</p>
        {children && <div className="mt-3">{children}</div>}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le message"
          className="rounded-md p-1 hover:bg-black/5 focus-visible:outline-2"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
export function FieldFeedback({ id, message }: { id: string; message: string }) {
  return (
    <p
      id={id}
      role="alert"
      className="sc-field-feedback mt-2 flex items-start gap-2 text-sm font-medium text-[#a12626]"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}
