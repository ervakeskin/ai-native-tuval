"use client";
import { motion } from "framer-motion";
import { ArrowUp, Mic } from "lucide-react";
import { useRef, useState } from "react";
import { useSpeech } from "./useSpeech";

type Props = {
  loading: boolean;
  docked: boolean;
  onSubmit: (text: string) => void;
};

export function PromptBar({ loading, docked, onSubmit }: Props) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  const speech = useSpeech(setValue);

  const submit = () => {
    const text = value.trim();
    if (!text || loading) return;
    onSubmit(text);
    setValue("");
    if (ref.current) ref.current.style.height = "";
  };

  return (
    <motion.div layoutId="prompt" transition={{ type: "spring", stiffness: 260, damping: 30 }} className="w-full">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className={`relative overflow-hidden rounded-2xl border bg-surface transition-[border-color,box-shadow] duration-300 ${
          loading ? "border-accent/50" : "border-line focus-within:border-faint"
        } ${docked ? "shadow-[0_8px_30px_rgba(0,0,0,0.08)]" : "shadow-[0_2px_12px_rgba(0,0,0,0.04)]"}`}
      >
        <div className="flex items-end gap-2 p-2 pl-4">
          <textarea
            ref={ref}
            rows={1}
            value={value}
            autoFocus
            disabled={loading}
            onChange={(e) => {
              setValue(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={docked ? "Tuvalde neyi değiştireyim?" : ""}
            aria-label="Ne yapmak istiyorsun?"
            className="max-h-40 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-[0.95rem] leading-6 outline-none placeholder:text-faint disabled:opacity-60"
          />
          {speech.supported && (
            <button
              type="button"
              onClick={speech.toggle}
              disabled={loading}
              aria-pressed={speech.listening}
              aria-label={speech.listening ? "Dinlemeyi durdur" : "Sesle yaz"}
              title={speech.error ?? "Sesle yaz"}
              className={`grid size-9 shrink-0 place-items-center rounded-xl transition hover:bg-paper disabled:opacity-30 ${
                speech.listening ? "bg-accent-soft text-accent" : speech.error ? "text-danger" : "text-muted"
              }`}
            >
              <Mic className="size-4" />
            </button>
          )}
          <button
            type="submit"
            disabled={loading || !value.trim()}
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-paper transition hover:opacity-85 disabled:opacity-20"
            aria-label="Gönder"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
        {/* Yükleme göstergesi: altta kayan ince çizgi */}
        {loading && (
          <div className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden">
            <div className="tuval-scan h-full w-2/5 bg-gradient-to-r from-transparent via-accent to-transparent" />
          </div>
        )}
      </form>
    </motion.div>
  );
}
