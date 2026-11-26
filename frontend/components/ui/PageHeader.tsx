
import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  description: string;
  eyebrow?: string;
  icon?: LucideIcon;
  breadcrumbs?: { label: string; href?: string }[];
  actions?: ReactNode;
};

export default function PageHeader({
  title,
  description,
  eyebrow,
  icon: Icon,
  breadcrumbs = [],
  actions,
}: PageHeaderProps) {
  return (
    <div className="mb-7">
      {breadcrumbs.length > 0 && (
        <nav
          aria-label="Breadcrumb"
          className="mb-5 flex flex-wrap items-center gap-2 text-xs text-[#637467]"
        >
          {breadcrumbs.map((item, index) => (
            <span key={`${item.label}-${index}`} className="flex items-center gap-2">
              {index > 0 && <ChevronRight size={13} />}
              {item.href ? (
                <Link href={item.href} className="hover:text-[#1E5A3B]">
                  {item.label}
                </Link>
              ) : (
                <span aria-current="page">{item.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}

      {eyebrow && (
        <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1E5A3B]">
          {Icon && <Icon size={15} />}
          {eyebrow}
        </div>
      )}

      <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight text-[#192B20] sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#718075]">
            {description}
          </p>
        </div>

        {actions && (
          <div className="flex w-full flex-wrap gap-3 sm:w-auto">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
