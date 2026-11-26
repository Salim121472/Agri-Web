
import type { ReactNode } from "react";

type DashboardCardProps = {
  children: ReactNode;
  className?: string;
  title?: string;
  action?: ReactNode;
};

export default function DashboardCard({
  children,
  className = "",
  title,
  action,
}: DashboardCardProps) {
  return (
    <section
      className={`
        min-w-0 rounded-2xl border border-[#E0E4DD]
        bg-white p-4 shadow-[0_1px_3px_rgba(20,48,28,0.04)]
        sm:p-5 ${className}
      `}
    >
      {(title || action) && (
        <div className="mb-5 flex items-center justify-between gap-3">
          {title && (
            <h2 className="text-sm font-semibold text-[#233528] sm:text-base">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}

      {children}
    </section>
  );
}
