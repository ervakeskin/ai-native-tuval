import type { Block, BlockSize, Layout } from "./types";

/** Tuval 12 sütunlu bir ızgaradır; y ve h satır cinsindendir. */
export const COLS = 12;
export const ROW_HEIGHT = 40;
export const GAP = 14;
export const MIN_W = 3;
export const MIN_H = 3;
const MAX_H = 24;

export const SIZE_W: Record<BlockSize, number> = { sm: 4, md: 6, lg: 12 };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

export function clampLayout(l: Layout): Layout {
  const w = clamp(l.w, MIN_W, COLS);
  return { w, h: clamp(l.h, MIN_H, MAX_H), x: clamp(l.x, 0, COLS - w), y: clamp(l.y, 0, 500) };
}

/** İçeriğe göre makul bir başlangıç yüksekliği. */
export function naturalHeight(block: Pick<Block, "type" | "data">): number {
  const d = block.data ?? {};
  switch (block.type) {
    case "checklist":
      return clamp(2 + (d.items?.length ?? 0) * 0.75, 4, 12);
    case "table":
      return clamp(2 + (d.rows?.length ?? 0) * 0.7, 4, 12);
    case "link-list":
      return clamp(1.5 + (d.links?.length ?? 0), 3, 10);
    case "note":
      return clamp(2.5 + String(d.markdown ?? "").length / 90, 3, 10);
    case "calendar":
      return 5;
    case "chart":
    case "code":
      return 6;
    case "countdown":
    case "weather":
    case "timer":
      return 4;
    default:
      return 3;
  }
}

const overlaps = (a: Layout, b: Layout) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Soldan sağa, yukarıdan aşağıya ilk boş yeri bulur. */
export function findFreeSpot(taken: Layout[], w: number, h: number): Layout {
  for (let y = 0; ; y++) {
    for (let x = 0; x + w <= COLS; x++) {
      const spot = { x, y, w, h };
      if (!taken.some((t) => overlaps(t, spot))) return spot;
    }
  }
}

/** Konumu olmayan kutulara boş yer verir (eski kayıtlar, yeni kutular). */
export function ensureLayouts(blocks: Block[]): Block[] {
  const taken = blocks.flatMap((b) => (b.layout ? [b.layout] : []));
  return blocks.map((b) => {
    if (b.layout) return b;
    const layout = findFreeSpot(taken, SIZE_W[b.size ?? "sm"], naturalHeight(b));
    taken.push(layout);
    return { ...b, layout };
  });
}

/**
 * Çakışmaları giderir: `anchors` (az önce taşınan/büyüyen kutular) yerinde
 * kalır, onlarla çakışanlar aşağı itilir. Çakışmayan kutular hiç oynamaz.
 */
export function resolveCollisions(blocks: Block[], anchors: Set<string>): Block[] {
  const order = [...blocks].sort((a, b) => {
    const pin = Number(anchors.has(b.id)) - Number(anchors.has(a.id));
    return pin || a.layout!.y - b.layout!.y || a.layout!.x - b.layout!.x;
  });
  const settled = new Map<string, Layout>();
  for (const b of order) {
    const l = { ...b.layout! };
    while ([...settled.values()].some((s) => overlaps(s, l))) l.y++;
    settled.set(b.id, l);
  }
  return blocks.map((b) => {
    const l = settled.get(b.id)!;
    return l.y === b.layout!.y ? b : { ...b, layout: l };
  });
}
