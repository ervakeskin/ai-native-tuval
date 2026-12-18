import { DAYS, DAY_LABELS } from "@/lib/schema";
import type { BlockViewProps } from "./types";

export function CalendarBlock({ data }: BlockViewProps<"calendar">) {
  // getDay(): 0 = pazar
  const today = DAYS[(new Date().getDay() + 6) % 7];
  return (
    // Dar kutuda günler alt alta, yalnızca dolu olanlar; genişte 7 sütun.
    <div className="@container">
    <div className="grid grid-cols-1 gap-px overflow-hidden @lg:grid-cols-7 rounded-lg border border-line bg-line text-sm">
      {DAYS.map((d) => {
        const events = data.events
          .filter((e) => e.day === d)
          .sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99", undefined, { numeric: true }));
        return (
          <div key={d} className={`min-w-0 bg-surface @lg:flex @lg:min-h-28 @lg:flex-col ${events.length ? "flex" : "hidden"}`}>
            <div
              className={`w-14 shrink-0 px-2 py-1.5 text-[0.7rem] @lg:w-auto font-medium uppercase tracking-wider ${
                d === today ? "text-accent" : "text-muted"
              }`}
            >
              {DAY_LABELS[d]}
              {d === today && <span className="ml-1 inline-block size-1 rounded-full bg-accent align-middle" />}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1 p-1 @lg:pt-0 @lg:pb-1.5">
              {events.map((e) => (
                <div key={e.id} className="rounded-md bg-accent-soft px-1.5 py-1 leading-tight" title={e.note}>
                  {e.time && <div className="text-[0.65rem] tabular-nums text-accent">{e.time}</div>}
                  <div className="break-words text-xs">{e.title}</div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
    </div>
  );
}
