import { z } from "zod";
import { BLOCK_TYPES, type Block, type BlockType, type Operation } from "./types";

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

/** "Vize Listesi" -> "vize-listesi" gibi kısa, güvenli bir kimlik üretir. */
export function slugify(input: string): string {
  const map: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };
  return (
    input
      .toLocaleLowerCase("tr")
      .replace(/[çğıöşü]/g, (c) => map[c] ?? c)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "kutu"
  );
}

const shortId = () => Math.random().toString(36).slice(2, 8);

const str = (max = 500) => z.coerce.string().transform((s) => s.slice(0, max));

/* ------------------------------------------------------------------ */
/* Kutu verisi şemaları                                                */
/* Her şema LLM'in küçük hatalarını tolere eder (string yerine sayı,   */
/* nesne yerine düz metin vb.) ama bileşenin beklediği şekli garanti   */
/* eder.                                                               */
/* ------------------------------------------------------------------ */

const noteData = z.object({ markdown: str(20_000).default("") });

const checklistItem = z.preprocess(
  (v) => (typeof v === "string" ? { text: v } : v),
  z.object({
    id: z.string().optional(),
    text: str(300),
    done: z.boolean().default(false),
  }),
);
const checklistData = z.object({
  items: z
    .array(checklistItem)
    .max(100)
    .default([])
    .transform((items) => {
      const seen = new Set<string>();
      return items.map((it) => {
        let id = it.id && !seen.has(it.id) ? it.id : slugify(it.text) || shortId();
        while (seen.has(id)) id = `${id}-${shortId()}`;
        seen.add(id);
        return { id, text: it.text, done: it.done };
      });
    }),
});

const cell = z.union([z.string(), z.number(), z.boolean(), z.null()]).transform((v) => (v === null ? "" : v));
const tableData = z.object({
  columns: z.array(str(100)).max(20).default([]),
  rows: z.array(z.array(cell).max(20)).max(200).default([]),
});

const chartPoint = z.object({
  label: str(60),
  value: z.coerce.number().refine(Number.isFinite, "sayı olmalı"),
});
const chartData = z.object({
  kind: z.enum(["bar", "line", "pie"]).catch("bar"),
  unit: str(20).optional(),
  points: z.array(chartPoint).max(60).default([]),
});

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
export const DAY_LABELS: Record<Day, string> = {
  mon: "Pzt",
  tue: "Sal",
  wed: "Çar",
  thu: "Per",
  fri: "Cum",
  sat: "Cmt",
  sun: "Paz",
};
const DAY_ALIASES: Record<string, Day> = {
  mon: "mon", monday: "mon", pzt: "mon", pazartesi: "mon",
  tue: "tue", tuesday: "tue", sal: "tue", salı: "tue", sali: "tue",
  wed: "wed", wednesday: "wed", çar: "wed", car: "wed", çarşamba: "wed", carsamba: "wed",
  thu: "thu", thursday: "thu", per: "thu", perşembe: "thu", persembe: "thu",
  fri: "fri", friday: "fri", cum: "fri", cuma: "fri",
  sat: "sat", saturday: "sat", cmt: "sat", cumartesi: "sat",
  sun: "sun", sunday: "sun", paz: "sun", pazar: "sun",
};
const day = z.preprocess(
  (v) => (typeof v === "string" ? DAY_ALIASES[v.trim().toLocaleLowerCase("tr")] ?? v : v),
  z.enum(DAYS),
);
const calendarEvent = z.object({
  id: z.string().optional(),
  day,
  time: z
    .string()
    .regex(/^\d{1,2}:\d{2}$/)
    .optional()
    .catch(undefined),
  title: str(120),
  note: str(200).optional(),
});
const calendarData = z.object({
  events: z
    .array(calendarEvent)
    .max(100)
    .default([])
    .transform((evs) => evs.map((e, i) => ({ ...e, id: e.id ?? `${e.day}-${i}-${slugify(e.title)}` }))),
});

const timerData = z.object({
  mode: z.enum(["countdown", "pomodoro"]).catch("countdown"),
  minutes: z.coerce.number().min(1).max(600).catch(25),
  breakMinutes: z.coerce.number().min(1).max(120).optional().catch(5),
  label: str(80).optional(),
});

const codeData = z.object({
  language: str(30).default("text"),
  code: str(20_000).default(""),
});

const kpiData = z.object({
  value: z.union([z.string(), z.number()]).transform(String),
  label: str(80).default(""),
  change: z.coerce.number().optional().catch(undefined),
  unit: str(12).optional(),
});

/** Yalnızca http(s) bağlantılarına izin ver: javascript: vb. engellenir. */
const safeUrl = z.string().refine((u) => {
  try {
    const p = new URL(u);
    return p.protocol === "http:" || p.protocol === "https:";
  } catch {
    return false;
  }
}, "geçersiz URL");
const linkListData = z.object({
  links: z
    .array(z.object({ title: str(120), url: safeUrl, description: str(200).optional() }))
    .max(50)
    .default([]),
});

const countdownData = z.object({
  // Saat dilimsiz tarih, kullanıcının yerel saati olarak yorumlanır.
  target: z.string().refine((t) => !Number.isNaN(Date.parse(t)), "geçersiz tarih"),
  start: z
    .string()
    .refine((t) => !Number.isNaN(Date.parse(t)))
    .optional()
    .catch(undefined),
  showProgress: z.boolean().catch(false).default(false),
  note: str(200).optional(),
});

const weatherData = z.object({ city: str(80).refine((c) => c.trim().length > 0, "şehir gerekli") });

const clockData = z.object({
  timeZone: z
    .string()
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat("tr", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, "geçersiz saat dilimi")
    .optional(),
  label: str(80).optional(),
});

export const blockDataSchemas = {
  note: noteData,
  checklist: checklistData,
  table: tableData,
  chart: chartData,
  calendar: calendarData,
  timer: timerData,
  code: codeData,
  kpi: kpiData,
  "link-list": linkListData,
  countdown: countdownData,
  weather: weatherData,
  clock: clockData,
} satisfies Record<BlockType, z.ZodType>;

export type BlockData = { [K in BlockType]: z.output<(typeof blockDataSchemas)[K]> };

/** Kutu verisini tipine göre doğrular. Geçersizse null döner. */
export function normalizeData<T extends BlockType>(type: T, data: unknown): BlockData[T] | null {
  const res = blockDataSchemas[type].safeParse(data ?? {});
  return res.success ? (res.data as BlockData[T]) : null;
}

/* ------------------------------------------------------------------ */
/* İşlem şemaları                                                      */
/* ------------------------------------------------------------------ */

const blockId = z
  .string()
  .min(1)
  .max(64)
  .transform((s) => slugify(s));
const size = z.enum(["sm", "md", "lg"]);

const layoutSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  w: z.number().finite(),
  h: z.number().finite(),
});

export const blockSchema = z.object({
  id: blockId,
  type: z.enum(BLOCK_TYPES),
  title: str(120),
  data: z.unknown(),
  size: size.optional().catch(undefined),
  layout: layoutSchema.optional().catch(undefined),
});

const opSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), block: blockSchema, afterId: z.string().optional() }),
  z.object({
    op: z.literal("update"),
    id: blockId,
    patch: z.object({
      title: str(120).optional(),
      data: z.record(z.string(), z.unknown()).optional(),
      size: size.optional(),
      layout: layoutSchema.partial().optional(),
    }),
  }),
  z.object({ op: z.literal("remove"), id: blockId }),
  z.object({ op: z.literal("reorder"), ids: z.array(blockId).max(100) }),
  z.object({ op: z.literal("message"), text: str(600) }),
]);

/**
 * LLM'den gelen ham işlem listesini doğrular. Geçersiz işlemler atlanır,
 * uygulama asla çökmez. Ekleme işlemlerinde kutu verisi de tipine göre
 * normalize edilir.
 */
export function parseOperations(raw: unknown): { operations: Operation[]; skipped: number } {
  const list = Array.isArray(raw) ? raw : [];
  const operations: Operation[] = [];
  let skipped = 0;
  let messages = 0;

  for (const item of list) {
    const res = opSchema.safeParse(item);
    if (!res.success) {
      skipped++;
      continue;
    }
    const op = res.data;
    if (op.op === "add") {
      const data = normalizeData(op.block.type, op.block.data);
      if (!data) {
        skipped++;
        continue;
      }
      operations.push({ op: "add", afterId: op.afterId, block: { ...op.block, data } as Block });
    } else if (op.op === "message") {
      // Yanıt başına en fazla bir mesaj.
      if (messages++ > 0 || !op.text.trim()) continue;
      operations.push(op);
    } else {
      operations.push(op as Operation);
    }
  }
  return { operations, skipped };
}

/** İstemciden gelen tuval durumunu (istek gövdesi) doğrulamak için. */
export const canvasRequestSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  blocks: z.array(blockSchema).max(60).default([]),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(2000) }))
    .max(20)
    .default([]),
  focusId: z.string().max(64).optional(),
  now: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    .optional(),
});
