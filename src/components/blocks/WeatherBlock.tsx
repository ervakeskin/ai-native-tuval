"use client";
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import type { BlockViewProps } from "./types";

type Forecast = {
  place: string;
  temp: number;
  code: number;
  days: { date: string; code: number; max: number; min: number }[];
};
type Result = { key: string; forecast?: Forecast; error?: string };

/** WMO hava kodu -> Türkçe açıklama ve ikon. */
function describe(code: number) {
  if (code === 0) return { text: "Açık", Icon: Sun };
  if (code <= 2) return { text: "Parçalı bulutlu", Icon: CloudSun };
  if (code === 3) return { text: "Bulutlu", Icon: Cloud };
  if (code <= 48) return { text: "Sisli", Icon: CloudFog };
  if (code <= 67) return { text: "Yağmurlu", Icon: CloudRain };
  if (code <= 77) return { text: "Karlı", Icon: CloudSnow };
  if (code <= 82) return { text: "Sağanak", Icon: CloudRain };
  if (code <= 86) return { text: "Kar sağanağı", Icon: CloudSnow };
  return { text: "Fırtınalı", Icon: CloudLightning };
}

async function getJson(url: string, signal: AbortSignal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

/** Open-Meteo: ücretsiz, API anahtarı gerektirmez. */
async function loadForecast(city: string, signal: AbortSignal): Promise<Forecast | null> {
  const geo = await getJson(
    `https://geocoding-api.open-meteo.com/v1/search?count=1&language=tr&name=${encodeURIComponent(city)}`,
    signal,
  );
  const place = geo.results?.[0];
  if (!place) return null;
  const f = await getJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
      "&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=4&timezone=auto",
    signal,
  );
  return {
    place: place.name,
    temp: f.current.temperature_2m,
    code: f.current.weather_code,
    days: f.daily.time.map((date: string, i: number) => ({
      date,
      code: f.daily.weather_code[i],
      max: f.daily.temperature_2m_max[i],
      min: f.daily.temperature_2m_min[i],
    })),
  };
}

export function WeatherBlock({ data }: BlockViewProps<"weather">) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${data.city}#${attempt}`;

  useEffect(() => {
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort("timeout"), 10_000);
    let active = true;
    loadForecast(data.city, ctrl.signal)
      .then((forecast) => {
        if (!active) return;
        setResult(forecast ? { key, forecast } : { key, error: `"${data.city}" bulunamadı.` });
      })
      .catch(() => active && setResult({ key, error: "Hava durumu alınamadı." }))
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      clearTimeout(timeout);
      ctrl.abort();
    };
  }, [data.city, key]);

  if (result?.key !== key) return <p className="text-sm text-muted">Hava durumu yükleniyor…</p>;
  if (!result.forecast) {
    return (
      <p className="text-sm text-muted">
        {result.error}{" "}
        <button onClick={() => setAttempt((a) => a + 1)} className="text-accent underline underline-offset-2">
          Tekrar dene
        </button>
      </p>
    );
  }
  const { place, temp, code, days } = result.forecast;
  const { text, Icon } = describe(code);
  return (
    <div>
      <div className="flex items-center gap-3">
        <Icon className="size-9 text-accent" strokeWidth={1.5} />
        <div>
          <div className="text-3xl font-semibold tracking-tight tabular-nums">{Math.round(temp)}°</div>
          <div className="text-xs text-muted">
            {place} · {text}
          </div>
        </div>
      </div>
      <ul className="mt-3 flex gap-4 text-xs">
        {days.slice(1).map((d) => {
          const Day = describe(d.code).Icon;
          return (
            <li key={d.date} className="flex items-center gap-1.5" title={describe(d.code).text}>
              <span className="text-muted">{new Date(`${d.date}T12:00`).toLocaleDateString("tr-TR", { weekday: "short" })}</span>
              <Day className="size-3.5 text-muted" />
              <span className="tabular-nums">
                {Math.round(d.max)}°<span className="text-muted">/{Math.round(d.min)}°</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
