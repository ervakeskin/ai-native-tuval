import { describe, expect, it } from "vitest";
import golden from "../../../golden.json";
import { mockOperations } from "../mock";
import { applyOperations } from "../reducer";
import { parseOperations } from "../schema";
import { activeProvider, callLLM } from "../server/llm";
import type { Operation } from "../types";

type Add = Extract<Operation, { op: "add" }>;

/** Metinleri büyük/küçük harf ve son ek farkına takılmadan, beklenenle başlıyor mu diye karşılaştırır. */
function matches(expected: unknown, actual: unknown): boolean {
  if (typeof expected === "string") {
    return String(actual).toLocaleLowerCase("tr").startsWith(expected.toLocaleLowerCase("tr"));
  }
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && expected.length === actual.length && expected.every((e, i) => matches(e, actual[i]));
  }
  if (expected && typeof expected === "object") {
    return Object.entries(expected).every(([k, v]) => matches(v, (actual as Record<string, unknown>)?.[k]));
  }
  return expected === actual;
}

function check(raw: unknown, c: (typeof golden.cases)[number]) {
  const { operations, skipped } = parseOperations(raw);
  expect(skipped, "şemaya uymayan işlem").toBe(0);
  const adds = operations.filter((o): o is Add => o.op === "add");
  expect(adds.map((a) => a.block.type)).toEqual([c.type]);
  expect(matches(c.data, adds[0].block.data), JSON.stringify(adds[0].block.data)).toBe(true);
  expect(applyOperations([], operations).blocks).toHaveLength(1);
}

describe("golden set: kural tabanlı demo modu", () => {
  it.each(golden.cases)("$intent → $type", (c) => {
    const run = () => mockOperations(c.intent, [], undefined, new Date(golden.now));
    check(run(), c);
    expect(run()).toEqual(run()); // aynı girdi, aynı çıktı
  });
});

// Gerçek modeli çağırır (ücretli/kotalı): npm run test:golden
const live = process.env.GOLDEN_LIVE === "1" && activeProvider() !== null;
describe.skipIf(!live)(`golden set: gerçek model (${activeProvider()})`, () => {
  it.each(golden.cases)(
    "$intent → $type",
    async (c) => check(await callLLM({ message: c.intent, blocks: [], history: [], now: golden.now }), c),
    60_000,
  );
});
