
import type { ReactNode } from "react";

type StatusTone = "success" | "warning" | "danger" | "neutral";

const toneClasses: Record<StatusTone, string> = {
  success: "bg-[#E5F3E9] text-[#217445]",
  warning: "bg-[#FFF0D8] text-[#A56811]",
  danger: "bg-[#FBE7E5] text-[#BB3934]",
  neutral: "bg-[#EEF0ED] text-[#5D6A60]",
};

export default function StatusBadge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: StatusTone;
}) {
  return (
    <span
      className={`inline-flex min-w-20 items-center justify-center rounded-full px-3 py-1 text-[11px] font-semibold ${toneClasses[tone]}`}
    >
      {children}
    </span>
  );
}
