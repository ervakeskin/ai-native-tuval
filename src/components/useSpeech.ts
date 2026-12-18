"use client";
import { useEffect, useRef, useState } from "react";

type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechWindow = { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

/** Web Speech API ile Türkçe sesli giriş. Desteklemeyen tarayıcıda düğme gizlenir. */
export function useSpeech(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<Recognition | null>(null);
  const w = window as unknown as SpeechWindow;
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;

  useEffect(() => () => ref.current?.abort(), []);

  const toggle = () => {
    if (listening) return ref.current?.stop();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "tr-TR";
    rec.interimResults = true;
    rec.onresult = (e) => onText(Array.from(e.results, (r) => r[0].transcript).join(""));
    rec.onerror = (e) =>
      setError(e.error === "not-allowed" ? "Mikrofon izni verilmedi" : "Ses anlaşılamadı, tekrar dene");
    rec.onend = () => setListening(false);
    ref.current = rec;
    setError(null);
    setListening(true);
    rec.start();
  };

  return { supported: Boolean(Ctor), listening, error, toggle };
}
