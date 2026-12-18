"use client";
import type { BlockViewProps } from "./types";
import { useNow } from "./useNow";

const DAY = 86_400_000;

export function CountdownBlock({ data }: BlockViewProps<"countdown">) {
  const now = useNow().getTime();
  const target = new Date(data.target).getTime();
  const left = Math.max(0, target - now);
  const parts = [
    { label: "gün", value: Math.floor(left / DAY) },
    { label: "saat", value: Math.floor(left / 3_600_000) % 24 },
    { label: "dk", value: Math.floor(left / 60_000) % 60 },
    { label: "sn", value: Math.floor(left / 1000) % 60 },
  ];
  // Başlangıç bilinmiyorsa son 30 günü esas al.
  const start = data.start ? new Date(data.start).getTime() : target - 30 * DAY;
  const progress = target > start ? Math.min(1, Math.max(0, (now - start) / (target - start))) : 1;

  return (
    <div>
      {left === 0 ? (
        <p className="text-2xl font-semibold tracking-tight">Zaman geldi</p>
      ) : (
        <div className="flex gap-5">
          {parts.map((p) => (
            <div key={p.label}>
              <div className="text-3xl font-semibold tracking-tight tabular-nums">{String(p.value).padStart(2, "0")}</div>
              <div className="text-xs text-muted">{p.label}</div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-2 text-xs text-muted">
        {new Date(data.target).toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short" })}
        {data.note && ` · ${data.note}`}
      </p>
      {data.showProgress && (
        <div
          role="progressbar"
          aria-label="Geçen süre"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-line"
        >
          <div className="h-full rounded-full bg-accent" style={{ width: `${progress * 100}%` }} />
        </div>
      )}
    </div>
  );
}
