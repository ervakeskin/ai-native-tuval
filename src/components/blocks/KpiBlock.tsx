import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { BlockViewProps } from "./types";

export function KpiBlock({ data }: BlockViewProps<"kpi">) {
  const up = (data.change ?? 0) >= 0;
  return (
    <div className="flex flex-col gap-1 py-1">
      <div className="flex items-baseline gap-1.5">
        <span className="text-4xl font-semibold tracking-tight tabular-nums">{data.value}</span>
        {data.unit && <span className="text-lg text-muted">{data.unit}</span>}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted">{data.label}</span>
        {data.change !== undefined && (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium tabular-nums ${
              up ? "bg-accent-soft text-accent" : "bg-danger/10 text-danger"
            }`}
          >
            {up ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
            {Math.abs(data.change)}%
          </span>
        )}
      </div>
    </div>
  );
}
