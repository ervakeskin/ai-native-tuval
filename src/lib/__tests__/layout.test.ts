import { ApiError } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { mockOperations } from "../mock";
import { applyOperations } from "../reducer";
import { parseOperations } from "../schema";
import { BadOutputError, describeLlmError, geminiOptions, parseJsonOperations, withFailover } from "../server/llm";
import { allowRequest } from "../server/rate-limit";
import type { Block, Layout } from "../types";

const note = (id: string, layout?: Layout): Block => ({ id, type: "note", title: id, data: { markdown: "x" }, layout });
const overlap = (a: Layout, b: Layout) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const noOverlap = (blocks: Block[]) =>
  blocks.every((a, i) => blocks.slice(i + 1).every((b) => !overlap(a.layout!, b.layout!)));

describe("yerleşim", () => {
  it("yeni kutu boş yere konur, sabitlenmiş kutular oynamaz", () => {
    const pinned = note("a", { x: 5, y: 2, w: 4, h: 4 });
    const r = applyOperations([pinned], [
      { op: "add", block: note("b") },
      { op: "add", block: { ...note("c"), size: "lg" } },
    ]);
    expect(r.blocks[0].layout).toEqual(pinned.layout);
    expect(noOverlap(r.blocks)).toBe(true);
    expect(r.blocks[2].layout!.w).toBe(12);
  });

  it("büyüyen kutu yalnızca çakıştığı komşuyu aşağı iter", () => {
    const blocks = [
      note("a", { x: 0, y: 0, w: 4, h: 4 }),
      note("b", { x: 4, y: 0, w: 4, h: 4 }),
      note("c", { x: 8, y: 0, w: 4, h: 4 }),
    ];
    const r = applyOperations(blocks, [{ op: "update", id: "a", patch: { layout: { w: 6 } } }]);
    expect(r.blocks.map((b) => b.layout)).toEqual([
      { x: 0, y: 0, w: 6, h: 4 },
      { x: 4, y: 4, w: 4, h: 4 },
      { x: 8, y: 0, w: 4, h: 4 },
    ]);
  });

  it("konum ve boyut tuval sınırlarında tutulur", () => {
    const r = applyOperations([note("a", { x: 0, y: 0, w: 4, h: 4 })], [
      { op: "update", id: "a", patch: { layout: { x: 99, w: 1, h: -5 } } },
    ]);
    expect(r.blocks[0].layout).toEqual({ x: 9, y: 0, w: 3, h: 3 });
  });
});

describe("demo modunda düzenleme", () => {
  const run = (blocks: Block[], msg: string, focus?: string) =>
    applyOperations(blocks, parseOperations(mockOperations(msg, blocks, focus, new Date("2026-12-18T10:00"))).operations).blocks;
  const base = run([], "Final sınavıma geri sayım koy");

  it("geri sayıma ilerleme çubuğu ekler, yeni kutu açmaz", () => {
    const r = run(base, "geri sayıma ilerleme çubuğu ekle");
    expect(r).toHaveLength(1);
    expect(r[0].data.showProgress).toBe(true);
  });

  it("taşır, büyütür, küçültür ve siler", () => {
    expect(run(base, "geri sayımı sağa taşı")[0].layout!.x).toBe(8);
    expect(run(base, "büyüt", base[0].id)[0].layout).toMatchObject({ w: 6, h: 5 });
    expect(run(base, "geri sayımı küçült")[0].layout).toMatchObject({ w: 3, h: 3 });
    expect(run(base, "geri sayımı sil")).toEqual([]);
  });

  it("hangi kutu olduğu belli değilse hiçbir şeyi silmez", () => {
    expect(run(base, "grafiği sil")).toHaveLength(1);
  });

  it("listeye madde ekler", () => {
    const list = run([], "Bugünkü yapılacaklarım");
    expect(run(list, "listeye süt al ekle")[0].data.items.at(-1).text).toBe("Süt al");
  });
});

describe("bozuk çıktı ve sınırlar", () => {
  it("JSON olmayan model çıktısını anlaşılır hataya çevirir", () => {
    for (const bad of [undefined, "", "merhaba", "{}", '{"operations":"x"}', "null"]) {
      expect(() => parseJsonOperations(bad)).toThrow(BadOutputError);
    }
    expect(describeLlmError(new BadOutputError())).toMatch(/kutu üretemedi/);
    expect(parseJsonOperations('{"operations":[]}')).toEqual([]);
  });

  it("geçersiz tarihli geri sayımı reddeder", () => {
    const raw = [{ op: "add", block: { id: "g", type: "countdown", title: "G", data: { target: "yakında" } } }];
    expect(parseOperations(raw)).toEqual({ operations: [], skipped: 1 });
  });

  it("dakikada 20 istekten fazlasını geri çevirir, sonra yeniden açar", () => {
    const now = 1_000_000;
    for (let i = 0; i < 20; i++) expect(allowRequest("ip", now)).toBe(true);
    expect(allowRequest("ip", now)).toBe(false);
    expect(allowRequest("ip", now + 60_001)).toBe(true);
  });
});

describe("Gemini yedekleri", () => {
  const options = { models: ["ana", "yedek"], keys: ["a", "b"] };
  const run = async (fail: Record<string, number>) => {
    const tried: string[] = [];
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await withFailover(options, async (model, key) => {
      tried.push(`${model}-${key}`);
      const status = fail[`${model}-${key}`] ?? fail[model];
      if (status) throw new ApiError({ status, message: "x" });
      return "tamam";
    }).catch((e: ApiError) => e.status);
    return { tried, result };
  };

  it("kota dolunca aynı modeli sıradaki anahtarla dener", async () => {
    expect(await run({ "ana-a": 429 })).toEqual({ tried: ["ana-a", "ana-b"], result: "tamam" });
  });
  it("model yoğunsa anahtar denemeden sıradaki modele geçer", async () => {
    expect(await run({ ana: 503 })).toEqual({ tried: ["ana-a", "yedek-a"], result: "tamam" });
  });
  it("geçersiz istekte başka seçenek denemez", async () => {
    expect(await run({ ana: 400 })).toEqual({ tried: ["ana-a"], result: 400 });
  });
  it("hepsi doluysa iki turdan sonra vazgeçer", async () => {
    const r = await run({ ana: 503, yedek: 429 });
    expect(r.tried).toHaveLength(6);
    expect(r.result).toBe(429);
  });
  it("kopya anahtarı bir kez sayar", () => {
    for (const [k, v] of [["", "a"], ["_2", "b"], ["_3", "b"], ["_4", ""], ["_5", ""]]) vi.stubEnv(`GEMINI_API_KEY${k}`, v);
    expect(geminiOptions().keys).toEqual(["a", "b"]);
    vi.unstubAllEnvs();
  });
});
