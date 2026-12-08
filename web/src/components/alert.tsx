import type { ReactNode } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "@/components/icons";

export type AlertTone = "notice" | "info" | "success" | "danger" | "warning";

interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

const ICONS: Record<AlertTone, typeof Info> = {
  notice: Info,
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertCircle
};

export function Alert({ tone = "notice", title, children, className = "" }: AlertProps) {
  // ponytail: static alert component, add animated dismissal when toast stream requested
  const IconComponent = ICONS[tone] ?? Info;
  const isDanger = tone === "danger";

  return (
    <div
      role={isDanger ? "alert" : "status"}
      aria-live={isDanger ? "assertive" : "polite"}
      data-tone={tone}
      className={className ? `alert ${className}` : "alert"}
    >
      <span className="alert__icon" aria-hidden="true">
        <IconComponent size={17} />
      </span>
      <div className="alert__body">
        {title ? <p className="alert__title">{title}</p> : null}
        <div>{children}</div>
      </div>
    </div>
  );
}
