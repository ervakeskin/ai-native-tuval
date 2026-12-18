"use client";
import type { BlockViewProps } from "./types";
import { useNow } from "./useNow";

export function ClockBlock({ data }: BlockViewProps<"clock">) {
  const now = useNow();
  const tz = { timeZone: data.timeZone };
  return (
    <div>
      <div className="text-4xl font-semibold tracking-tight tabular-nums">
        {now.toLocaleTimeString("tr-TR", { ...tz, hour: "2-digit", minute: "2-digit" })}
      </div>
      <p className="mt-1 text-sm text-muted">
        {data.label && `${data.label} · `}
        {now.toLocaleDateString("tr-TR", { ...tz, weekday: "long", day: "numeric", month: "long" })}
      </p>
    </div>
  );
}
