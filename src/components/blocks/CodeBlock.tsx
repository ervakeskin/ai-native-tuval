"use client";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import type { BlockViewProps } from "./types";

export function CodeBlock({ data }: BlockViewProps<"code">) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* pano izni yoksa sessizce geç */
    }
  };
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-paper">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
        <span className="font-mono text-[0.7rem] uppercase tracking-wider text-muted">{data.language}</span>
        <button
          onClick={copy}
          className="flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted hover:bg-surface hover:text-ink"
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Kopyalandı" : "Kopyala"}
        </button>
      </div>
      <pre className="max-h-96 overflow-auto p-3 font-mono text-[0.8rem] leading-relaxed">
        <code>{data.code}</code>
      </pre>
    </div>
  );
}
