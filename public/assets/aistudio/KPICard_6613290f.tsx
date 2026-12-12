import React from "react";
import { LucideIcon } from "lucide-react";

interface KPICardProps {
  id: string;
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  variant?: "positive" | "negative" | "neutral" | "default" | "emotion";
}

export const KPICard: React.FC<KPICardProps> = ({
  id,
  label,
  value,
  subtext,
  icon: Icon,
  variant = "default",
}) => {
  const getVariantStyles = () => {
    switch (variant) {
      case "positive":
        return {
          iconBg: "bg-emerald-50",
          iconColor: "text-emerald-600",
          border: "border-emerald-100",
          valueColor: "text-emerald-600",
        };
      case "negative":
        return {
          iconBg: "bg-rose-50",
          iconColor: "text-rose-600",
          border: "border-rose-100",
          valueColor: "text-rose-600",
        };
      case "neutral":
        return {
          iconBg: "bg-slate-100",
          iconColor: "text-slate-600",
          border: "border-slate-200",
          valueColor: "text-slate-700",
        };
      case "emotion":
        return {
          iconBg: "bg-indigo-50",
          iconColor: "text-indigo-600",
          border: "border-indigo-100",
          valueColor: "text-indigo-700",
        };
      default:
        return {
          iconBg: "bg-blue-50",
          iconColor: "text-blue-600",
          border: "border-slate-200",
          valueColor: "text-slate-900",
        };
    }
  };

  const styles = getVariantStyles();

  return (
    <div
      id={id}
      className={`relative overflow-hidden rounded-2xl border bg-white p-5 shadow-xs transition hover:shadow-md ${styles.border}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {label}
        </span>
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${styles.iconBg} ${styles.iconColor}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>

      <div className="mt-3">
        <div className={`text-2xl font-black tracking-tight ${styles.valueColor}`}>
          {value}
        </div>
        {subtext && (
          <p className="mt-1 text-xs text-slate-400 font-medium truncate">
            {subtext}
          </p>
        )}
      </div>
    </div>
  );
};
