
import type { LucideIcon } from "lucide-react";
import type { ReportDefinition } from "@/data/reports/reports";
import DashboardCard from "@/components/dashboard/DashboardCard";

type ReportCardProps = {
  report: ReportDefinition;
  icon: LucideIcon;
  onOpen: (id: ReportDefinition["id"]) => void;
};

export default function ReportCard({
  report,
  icon: Icon,
  onOpen,
}: ReportCardProps) {
  return (
    <DashboardCard className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E7F2E9] text-[#1E5A3B]">
          <Icon size={21} strokeWidth={1.8} />
        </div>
      </div>

      <h3 className="mt-5 text-base font-bold text-[#1D3024]">
        {report.title}
      </h3>

      <p className="mt-2 flex-1 text-sm leading-6 text-[#78857B]">
        {report.description}
      </p>

      <button
        type="button"
        onClick={() => onOpen(report.id)}
        className="mt-5 inline-flex h-10 w-fit items-center justify-center rounded-lg border border-[#DCE2D9] bg-white px-5 text-sm font-semibold text-[#1E5A3B] transition hover:border-[#1E5A3B] hover:bg-[#EDF4EE]"
      >
        Open
      </button>
    </DashboardCard>
  );
}
