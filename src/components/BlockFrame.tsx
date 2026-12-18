"use client";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Maximize2, Minimize2, MoreHorizontal, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { normalizeData } from "@/lib/schema";
import type { Block } from "@/lib/types";
import { BLOCK_VIEWS } from "./blocks";

type Props = {
  block: Block;
  highlighted: boolean;
  /** Henüz saklanmamış önizleme kutusu. */
  draft: boolean;
  /** Silinirken kısa süre solan kopya. */
  leaving: boolean;
  busy: boolean;
  onDataChange: (id: string, data: unknown) => void;
  onResize: (id: string, step: 1 | -1) => void;
  onRemove: (id: string) => void;
  onAiEdit: (id: string, request: string) => void;
};

export function BlockFrame({ block, highlighted, draft, leaving, busy, onDataChange, onResize, onRemove, onAiEdit }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [request, setRequest] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  const View = BLOCK_VIEWS[block.type] as React.ComponentType<{ data: unknown; onDataChange: (d: unknown) => void }>;
  // Durum localStorage'dan da gelebilir: render öncesi bir kez daha doğrula.
  const data = normalizeData(block.type, block.data);

  const submitEdit = () => {
    const text = request.trim();
    if (!text) return;
    onAiEdit(block.id, text);
    setRequest("");
    setEditing(false);
  };

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.97 }}
      animate={leaving ? { opacity: 0, scale: 0.96 } : { opacity: 1, scale: 1 }}
      transition={{ duration: 0.18 }}
      aria-label={block.title}
      data-draft={draft || undefined}
      data-menu-open={menuOpen || undefined}
      className={`group/card relative flex h-full min-w-0 flex-col rounded-2xl border bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[border-color,box-shadow] duration-700 ${
        draft ? "border-dashed border-accent" : highlighted ? "border-accent shadow-[0_0_0_4px_var(--accent-soft)]" : "border-line"
      }`}
    >
      <header className="drag-handle flex items-center justify-between gap-2 px-4 pt-3.5 pb-2 md:cursor-grab md:active:cursor-grabbing">
        <h2 className="truncate text-[0.82rem] font-medium tracking-tight">{block.title}</h2>
        {draft && <span className="ml-auto shrink-0 text-[0.68rem] font-medium text-accent">Önizleme</span>}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="rounded-md p-1 text-faint opacity-60 transition hover:bg-paper hover:text-ink group-hover/card:opacity-100 focus-visible:opacity-100"
            aria-label="Kutu menüsü"
            aria-expanded={menuOpen}
          >
            <MoreHorizontal className="size-4" />
          </button>
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.12 }}
                className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-xl border border-line bg-surface p-1 text-sm shadow-lg"
              >
                <MenuItem
                  icon={<Sparkles className="size-3.5" />}
                  label="AI ile düzenle"
                  onClick={() => {
                    setEditing(true);
                    setMenuOpen(false);
                  }}
                />
                <MenuItem
                  icon={<Maximize2 className="size-3.5" />}
                  label="Büyüt"
                  onClick={() => onResize(block.id, 1)}
                />
                <MenuItem
                  icon={<Minimize2 className="size-3.5" />}
                  label="Küçült"
                  onClick={() => onResize(block.id, -1)}
                />
                <MenuItem
                  icon={<Trash2 className="size-3.5" />}
                  label="Sil"
                  danger
                  onClick={() => {
                    onRemove(block.id);
                    setMenuOpen(false);
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      <div className="min-h-0 min-w-0 flex-1 overflow-auto px-4 pb-4">
        {data ? (
          <View data={data} onDataChange={(d) => onDataChange(block.id, d)} />
        ) : (
          <p className="text-sm text-muted">Bu kutunun verisi okunamadı.</p>
        )}
      </div>

      <AnimatePresence>
        {editing && (
          <motion.form
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="shrink-0 overflow-hidden border-t border-line"
            onSubmit={(e) => {
              e.preventDefault();
              submitEdit();
            }}
          >
            <div className="flex items-center gap-2 px-3 py-2">
              <Sparkles className="size-3.5 shrink-0 text-accent" />
              <input
                autoFocus
                value={request}
                onChange={(e) => setRequest(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
                placeholder="Bu kutuda ne değişsin?"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-faint"
              />
              <button
                type="submit"
                disabled={busy || !request.trim()}
                className="grid size-6 place-items-center rounded-full bg-ink text-paper disabled:opacity-30"
                aria-label="Gönder"
              >
                <ArrowUp className="size-3.5" />
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-paper ${
        danger ? "text-danger" : ""
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
