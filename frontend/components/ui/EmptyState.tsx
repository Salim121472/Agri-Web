
import type { LucideIcon } from "lucide-react";
import { SearchX } from "lucide-react";
import type { ReactNode } from "react";

type EmptyStateProps = {
  title: string;
  description: string;
  icon?: LucideIcon;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
};

export default function EmptyState({
  title,
  description,
  icon: Icon = SearchX,
  primaryAction,
  secondaryAction,
}: EmptyStateProps) {
  return (
    <div className="flex min-h-[380px] w-full flex-col items-center justify-center px-4 py-12 text-center sm:min-h-[440px]">
      <div className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-[#1E5A3B] text-white">
        <Icon size={28} strokeWidth={1.8} />
      </div>

      <h2 className="mt-7 text-xl font-bold tracking-tight text-[#1C2D22] sm:text-2xl">
        {title}
      </h2>

      <p className="mt-3 max-w-lg text-sm leading-6 text-[#718075] sm:text-base">
        {description}
      </p>

      {(primaryAction || secondaryAction) && (
        <div className="mt-7 flex w-full flex-wrap items-center justify-center gap-3">
          {secondaryAction}
          {primaryAction}
        </div>
      )}
    </div>
  );
}
