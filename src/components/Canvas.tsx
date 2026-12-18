"use client";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Check, Download, Eraser, LogOut, Moon, Sun, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { applyLayouts, applyOperations } from "@/lib/reducer";
import { loadBlocks, saveBlocks } from "@/lib/storage";
import type { Block, CanvasResponse, ChatTurn, Layout, Operation } from "@/lib/types";
import { BlockFrame } from "./BlockFrame";
import { BlockGrid } from "./BlockGrid";
import { PromptBar } from "./PromptBar";

const MAX_UNDO = 30;
const MAX_HISTORY = 10;
/** Sunucu 45 sn'de vazgeçer; bu sınır bağlantı tamamen koptuğunda devreye girer. */
const REQUEST_TIMEOUT = 55_000;

const YES = /^(evet|e|olur|tamam|sakla|kaydet|ekle|evet,? sakla)[.!]?$/;
const NO = /^(hayır|h|yok|vazgeç|istemiyorum|saklama|iptal)[.!]?$/;

type Bubble = { text: string; kind: "info" | "error" };
/** `drafts`: önizlemedeki, kullanıcının henüz "Evet" demediği kutuların kimlikleri. */
type CanvasState = { blocks: Block[]; drafts: string[] };

const savedOf = (s: CanvasState) => s.blocks.filter((b) => !s.drafts.includes(b.id));
const pad = (n: number) => String(n).padStart(2, "0");

function localNow(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function Canvas({ user, onLogout }: { user: string; onLogout: () => void }) {
  // Bu bileşen yalnızca tarayıcıda render edilir (bkz. ClientApp), bu
  // yüzden durum doğrudan localStorage'dan başlatılabilir.
  const [state, setState] = useState<CanvasState>(() => ({ blocks: loadBlocks(user), drafts: [] }));
  const [past, setPast] = useState<Block[][]>([]);
  const [ghosts, setGhosts] = useState<Block[]>([]);
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [highlighted, setHighlighted] = useState<string[]>([]);
  const [demo, setDemo] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const highlightTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ghostTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // En güncel durum: ağ isteği sürerken yapılan elle değişiklikler kaybolmasın.
  const stateRef = useRef(state);
  const { blocks, drafts } = state;

  useEffect(() => {
    fetch("/api/canvas")
      .then((r) => r.json())
      .then((d: { demo?: boolean }) => setDemo(Boolean(d.demo)))
      .catch(() => {});
  }, []);

  // Yalnızca onaylanan kutular kaydedilir; önizleme yenilemede kaybolur.
  useEffect(() => saveBlocks(user, savedOf(state)), [user, state]);

  /* --- Durum değişiklikleri --- */
  const replace = useCallback((next: CanvasState, undoable = true) => {
    const prev = stateRef.current;
    const before = savedOf(prev);
    if (undoable && JSON.stringify(before) !== JSON.stringify(savedOf(next))) {
      setPast((p) => [...p.slice(-(MAX_UNDO - 1)), before]);
    }
    const gone = prev.blocks.filter((b) => !next.blocks.some((n) => n.id === b.id));
    if (gone.length) {
      setGhosts(gone);
      clearTimeout(ghostTimer.current);
      ghostTimer.current = setTimeout(() => setGhosts([]), 200);
    }
    stateRef.current = next;
    setState(next);
  }, []);

  const flash = useCallback((ids: string[]) => {
    if (!ids.length) return;
    setHighlighted(ids);
    clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlighted([]), 1800);
  }, []);

  /** İşlemleri uygular. Yeni kutular önizleme olarak eklenir. */
  const commit = useCallback(
    (ops: Operation[], { undoable = true, highlight = true } = {}) => {
      const current = stateRef.current;
      const result = applyOperations(current.blocks, ops);
      const known = new Set(current.blocks.map((b) => b.id));
      const added = result.blocks.filter((b) => !known.has(b.id)).map((b) => b.id);
      const kept = current.drafts.filter((id) => result.blocks.some((b) => b.id === id));
      replace({ blocks: result.blocks, drafts: [...kept, ...added] }, undoable);
      if (highlight) flash(result.changedIds);
      return result;
    },
    [flash, replace],
  );

  const acceptDrafts = () => {
    const { blocks, drafts } = stateRef.current;
    if (!drafts.length) return;
    replace({ blocks, drafts: [] });
    flash(drafts);
    setBubble(null);
  };
  const rejectDrafts = () => {
    const current = stateRef.current;
    if (!current.drafts.length) return;
    replace({ blocks: savedOf(current), drafts: [] });
    setHistory((h) => [...h, { role: "user" as const, text: "Önizlemeyi reddettim, kutuyu saklama." }].slice(-MAX_HISTORY));
    setBubble({ text: "Tamam, saklamadım.", kind: "info" });
  };

  const send = async (message: string, focusId?: string) => {
    const answer = message.trim().toLocaleLowerCase("tr");
    if (!focusId && stateRef.current.drafts.length) {
      if (YES.test(answer)) return acceptDrafts();
      if (NO.test(answer)) return rejectDrafts();
    }
    setLoading(true);
    setBubble(null);
    try {
      const res = await fetch("/api/canvas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, blocks: stateRef.current.blocks, history, focusId, now: localNow() }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT),
      });
      // Barındırma platformu hata durumunda JSON yerine HTML dönebilir.
      const data = (await res.json().catch(() => null)) as CanvasResponse | null;
      if (!res.ok || !data || data.error || !Array.isArray(data.operations)) {
        setBubble({ text: data?.error ?? "Sunucu beklenmeyen bir yanıt verdi. Tekrar dene.", kind: "error" });
        return;
      }
      setDemo(data.demo);
      const result = commit(data.operations);
      const text = result.message ?? (result.changedIds.length ? null : "Tuvalde değiştirecek bir şey bulamadım.");
      if (text) setBubble({ text, kind: "info" });
      setHistory((h) =>
        [
          ...h,
          { role: "user" as const, text: focusId ? `[${focusId} kutusu için] ${message}` : message },
          { role: "assistant" as const, text: result.message ?? `${data.operations.length} işlem uygulandı.` },
        ].slice(-MAX_HISTORY),
      );
    } catch (err) {
      const timedOut = err instanceof DOMException && err.name === "TimeoutError";
      setBubble({ text: timedOut ? "Yanıt çok uzun sürdü. Tekrar dene." : "Sunucuya ulaşılamadı. Bağlantını kontrol et.", kind: "error" });
    } finally {
      setLoading(false);
    }
  };

  /* --- Elle yapılan değişiklikler (sonraki LLM çağrısı bunları görür) --- */
  const onDataChange = (id: string, data: unknown) =>
    commit([{ op: "update", id, patch: { data } }], { undoable: false, highlight: false });
  const onResize = (id: string, step: 1 | -1) => {
    const layout = stateRef.current.blocks.find((b) => b.id === id)?.layout;
    if (!layout) return;
    commit([{ op: "update", id, patch: { layout: { w: layout.w + 2 * step, h: layout.h + step } } }], { highlight: false });
  };
  const onRemove = (id: string) => commit([{ op: "remove", id }]);
  const onLayouts = (layouts: Map<string, Layout>) =>
    replace({ ...stateRef.current, blocks: applyLayouts(stateRef.current.blocks, layouts) });

  /* --- Araç çubuğu --- */
  const undo = () => {
    const prev = past.at(-1);
    if (!prev) return;
    setPast((p) => p.slice(0, -1));
    replace({ blocks: prev, drafts: [] }, false);
    setBubble(null);
  };
  const clear = () => {
    replace({ blocks: [], drafts: [] });
    setHistory([]);
    setBubble(null);
  };
  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ blocks: savedOf(state) }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tuval-${localNow().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("tuval:theme", next ? "dark" : "light");
    } catch {
      /* gizli mod vb. */
    }
  };

  // Silinen kutular kısa bir solma animasyonu için bir an daha çizilir.
  const leaving = ghosts.filter((g) => !blocks.some((b) => b.id === g.id));
  const visible = leaving.length ? [...blocks, ...leaving] : blocks;
  const empty = visible.length === 0;

  return (
    <LayoutGroup>
      {/* Üst araç çubuğu */}
      <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 pr-2">
          <span className="text-sm font-semibold tracking-tight">tuval</span>
          <span className="hidden max-w-32 truncate text-sm sm:inline text-muted">{user}</span>
          {demo && (
            <span className="whitespace-nowrap rounded-full border border-dashed border-faint px-2 py-0.5 text-[0.68rem] font-medium text-muted">
              Demo modu
            </span>
          )}
        </div>
        <nav className="flex items-center gap-0.5 rounded-xl border border-line bg-surface/80 p-0.5 backdrop-blur">
          <ToolButton onClick={clear} disabled={!blocks.length} icon={<Eraser className="size-3.5" />} label="Tuvali temizle" />
          <ToolButton onClick={undo} disabled={!past.length} icon={<Undo2 className="size-3.5" />} label="Geri al" />
          <ToolButton onClick={exportJson} disabled={!savedOf(state).length} icon={<Download className="size-3.5" />} label="JSON dışa aktar" />
          <span className="mx-0.5 h-4 w-px bg-line" />
          <ToolButton
            onClick={toggleTheme}
            icon={dark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
            label={dark ? "Açık tema" : "Koyu tema"}
            iconOnly
          />
          <ToolButton onClick={onLogout} icon={<LogOut className="size-3.5" />} label="Çıkış yap" iconOnly />
        </nav>
      </header>

      {empty ? (
        /* Boş tuval: ortada tek giriş kutusu */
        <main className="flex min-h-dvh flex-col items-center justify-center px-5">
          <div className="w-full max-w-xl">
            <PromptBar loading={loading} docked={false} onSubmit={(t) => send(t)} />
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.8 }}
              className="mt-4 text-center text-sm text-faint"
            >
              Ne yapmak istiyorsun?
            </motion.p>
            <AnimatePresence>{bubble && <MessageBubble bubble={bubble} onClose={() => setBubble(null)} />}</AnimatePresence>
          </div>
        </main>
      ) : (
        <>
          <main className="mx-auto max-w-7xl px-4 pt-16 pb-56 sm:px-6">
            <BlockGrid
              blocks={visible}
              onLayouts={onLayouts}
              renderBlock={(b) => (
                <BlockFrame
                  block={b}
                  busy={loading}
                  draft={drafts.includes(b.id)}
                  leaving={leaving.includes(b)}
                  highlighted={highlighted.includes(b.id)}
                  onDataChange={onDataChange}
                  onResize={onResize}
                  onRemove={onRemove}
                  onAiEdit={(id, request) => send(request, id)}
                />
              )}
            />
          </main>

          {/* Alta sabitlenmiş giriş alanı */}
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-paper via-paper/90 to-transparent px-4 pt-10 pb-5">
            <div className="pointer-events-auto mx-auto w-full max-w-2xl">
              <AnimatePresence>{bubble && <MessageBubble bubble={bubble} onClose={() => setBubble(null)} docked />}</AnimatePresence>
              {drafts.length > 0 && (
                <div
                  role="group"
                  aria-label="Önizleme onayı"
                  className="mb-2.5 flex items-center justify-between gap-3 rounded-2xl border border-dashed border-accent bg-surface py-2 pr-2 pl-4"
                >
                  <span className="text-sm font-medium">
                    {drafts.length > 1 ? `${drafts.length} kutuyu saklayayım mı?` : "Saklayayım mı?"}
                  </span>
                  <span className="flex gap-1.5">
                    <button
                      onClick={rejectDrafts}
                      disabled={loading}
                      className="flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-paper disabled:opacity-40"
                    >
                      <X className="size-3.5" /> Hayır
                    </button>
                    <button
                      onClick={acceptDrafts}
                      disabled={loading}
                      className="flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-surface hover:opacity-85 disabled:opacity-40"
                    >
                      <Check className="size-3.5" /> Evet
                    </button>
                  </span>
                </div>
              )}
              <PromptBar loading={loading} docked onSubmit={(t) => send(t)} />
            </div>
          </div>
        </>
      )}
    </LayoutGroup>
  );
}

function ToolButton({
  onClick,
  disabled,
  icon,
  label,
  iconOnly,
}: {
  onClick: () => void;
  disabled?: boolean;
  icon: React.ReactNode;
  label: string;
  iconOnly?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted transition hover:bg-paper hover:text-ink disabled:pointer-events-none disabled:opacity-35"
    >
      {icon}
      {!iconOnly && <span className="hidden sm:inline">{label}</span>}
    </button>
  );
}

function MessageBubble({ bubble, onClose, docked }: { bubble: Bubble; onClose: () => void; docked?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      className={`flex ${docked ? "mb-2.5" : "mt-5 justify-center"}`}
    >
      <div
        role={bubble.kind === "error" ? "alert" : "status"}
        className={`flex max-w-full items-start gap-2 rounded-2xl rounded-bl-md border px-3.5 py-2 text-sm leading-snug shadow-sm ${
          bubble.kind === "error" ? "border-danger/30 bg-surface text-danger" : "border-line bg-surface text-ink"
        }`}
      >
        <span>{bubble.text}</span>
        <button onClick={onClose} className="mt-0.5 shrink-0 text-faint hover:text-ink" aria-label="Kapat">
          <X className="size-3.5" />
        </button>
      </div>
    </motion.div>
  );
}
