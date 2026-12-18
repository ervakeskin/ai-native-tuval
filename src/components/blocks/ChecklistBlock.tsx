import { Check } from "lucide-react";
import type { BlockViewProps } from "./types";

export function ChecklistBlock({ data, onDataChange }: BlockViewProps<"checklist">) {
  const done = data.items.filter((i) => i.done).length;
  const toggle = (id: string) =>
    onDataChange({ items: data.items.map((i) => (i.id === id ? { ...i, done: !i.done } : i)) });

  if (!data.items.length) return <p className="text-sm text-muted">Liste boş.</p>;

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-500"
            style={{ width: `${(done / data.items.length) * 100}%` }}
          />
        </div>
        <span className="text-xs tabular-nums text-muted">
          {done}/{data.items.length}
        </span>
      </div>
      <ul className="space-y-0.5">
        {data.items.map((item) => (
          <li key={item.id}>
            <label className="group flex cursor-pointer items-start gap-2.5 rounded-md px-1 py-1.5 hover:bg-paper">
              <input type="checkbox" className="peer sr-only" checked={item.done} onChange={() => toggle(item.id)} />
              <span
                className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-[5px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40 ${
                  item.done ? "border-accent bg-accent text-surface" : "border-faint group-hover:border-muted"
                }`}
              >
                {item.done && <Check className="size-3" strokeWidth={3} />}
              </span>
              <span className={`text-sm leading-snug ${item.done ? "text-muted line-through decoration-faint" : ""}`}>
                {item.text}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
