import { ArrowUpRight } from "lucide-react";
import type { BlockViewProps } from "./types";

export function LinkListBlock({ data }: BlockViewProps<"link-list">) {
  if (!data.links.length) return <p className="text-sm text-muted">Bağlantı yok.</p>;
  return (
    <ul className="-mx-1 space-y-0.5">
      {data.links.map((l, i) => (
        <li key={i}>
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="group flex items-start justify-between gap-3 rounded-md px-1 py-1.5 hover:bg-paper"
          >
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium group-hover:text-accent">{l.title}</span>
              <span className="block truncate text-xs text-muted">{l.description || new URL(l.url).hostname}</span>
            </span>
            <ArrowUpRight className="mt-0.5 size-3.5 shrink-0 text-faint group-hover:text-accent" />
          </a>
        </li>
      ))}
    </ul>
  );
}
