"use client";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import type { BlockViewProps } from "./types";

type Phase = "work" | "break";

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export function TimerBlock({ data }: BlockViewProps<"timer">) {
  const workSec = Math.round(data.minutes * 60);
  const breakSec = Math.round((data.breakMinutes ?? 5) * 60);
  const [phase, setPhase] = useState<Phase>("work");
  const [left, setLeft] = useState(workSec);
  const [running, setRunning] = useState(false);
  const [rounds, setRounds] = useState(0);

  // Süre ayarı (ör. AI güncellemesiyle) değişirse zamanlayıcıyı sıfırla.
  const [prevConfig, setPrevConfig] = useState(`${workSec}-${breakSec}-${data.mode}`);
  const config = `${workSec}-${breakSec}-${data.mode}`;
  if (config !== prevConfig) {
    setPrevConfig(config);
    setPhase("work");
    setLeft(workSec);
    setRunning(false);
  }

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [running]);

  // Süre bittiğinde: pomodoroda faz değiştir, geri sayımda dur.
  if (running && left === 0) {
    if (data.mode === "pomodoro") {
      const next: Phase = phase === "work" ? "break" : "work";
      if (phase === "work") setRounds((r) => r + 1);
      setPhase(next);
      setLeft(next === "work" ? workSec : breakSec);
    } else {
      setRunning(false);
    }
  }

  const total = phase === "work" ? workSec : breakSec;
  const progress = 1 - left / total;
  const R = 44;
  const C = 2 * Math.PI * R;

  return (
    <div className="flex items-center gap-5">
      <div className="relative size-28 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90">
          <circle cx="50" cy="50" r={R} fill="none" stroke="var(--line)" strokeWidth="5" />
          <circle
            cx="50"
            cy="50"
            r={R}
            fill="none"
            stroke={phase === "work" ? "var(--accent)" : "var(--c2)"}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
            className="transition-[stroke-dashoffset] duration-1000 ease-linear"
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="font-mono text-xl tabular-nums">{fmt(left)}</span>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div>
          <div className="text-sm font-medium">{data.label || (data.mode === "pomodoro" ? "Pomodoro" : "Geri sayım")}</div>
          <div className="text-xs text-muted">
            {data.mode === "pomodoro"
              ? `${phase === "work" ? "Odak" : "Mola"} · ${rounds} tur tamamlandı`
              : left === 0
                ? "Süre doldu"
                : `${data.minutes} dakika`}
          </div>
        </div>
        <div className="flex gap-1.5">
          <button
            onClick={() => {
              if (left === 0) setLeft(total);
              setRunning((r) => !r);
            }}
            className="flex items-center gap-1 rounded-md bg-ink px-2.5 py-1 text-xs font-medium text-paper hover:opacity-85"
          >
            {running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            {running ? "Duraklat" : "Başlat"}
          </button>
          <button
            onClick={() => {
              setRunning(false);
              setPhase("work");
              setLeft(workSec);
            }}
            className="rounded-md border border-line p-1 text-muted hover:text-ink"
            aria-label="Sıfırla"
          >
            <RotateCcw className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
