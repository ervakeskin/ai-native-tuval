import { clampLayout, ensureLayouts, findFreeSpot, naturalHeight, resolveCollisions, SIZE_W } from "./layout";
import { normalizeData } from "./schema";
import type { Block, BlockPatch, Operation } from "./types";

export type ApplyResult = {
  blocks: Block[];
  /** Bu işlem grubunda eklenen ya da güncellenen kutuların kimlikleri. */
  changedIds: string[];
  /** Kullanıcıya gösterilecek kısa açıklama (varsa). */
  message?: string;
  /** Uygulanamayan (ör. olmayan bir kutuyu güncelleyen) işlem sayısı. */
  skipped: number;
};

function patchBlock(block: Block, patch: BlockPatch): Block | null {
  const next: Block = { ...block };
  const layout = { ...block.layout! };
  if (patch.title !== undefined) next.title = patch.title;
  if (patch.data !== undefined) {
    // Veri sığ (üst seviye anahtar bazında) birleştirilir: LLM yalnızca
    // değişen alanları gönderebilir; diziler ise bütün olarak değişir.
    const data = normalizeData(block.type, { ...(block.data ?? {}), ...(patch.data ?? {}) });
    if (!data) return null;
    next.data = data;
    // Kullanıcı yüksekliği elle değiştirmediyse kutu içerikle birlikte büyür.
    if (layout.h === naturalHeight(block)) layout.h = Math.max(layout.h, naturalHeight(next));
  }
  if (patch.size !== undefined) layout.w = SIZE_W[patch.size];
  next.layout = clampLayout({ ...layout, ...patch.layout });
  return next;
}

/**
 * Saf reducer: mevcut tuvale bir işlem listesini sırayla uygular.
 * Girdi dizisini asla değiştirmez; geçersiz işlemleri sessizce atlar.
 */
export function applyOperations(blocks: Block[], ops: Operation[]): ApplyResult {
  let state = ensureLayouts(blocks);
  const changed = new Set<string>();
  let message: string | undefined;
  let skipped = 0;

  for (const op of ops) {
    switch (op.op) {
      case "add": {
        const data = normalizeData(op.block.type, op.block.data);
        if (!data) {
          skipped++;
          break;
        }
        const { size, layout, ...rest } = op.block;
        const block: Block = { ...rest, data };
        const existing = state.findIndex((b) => b.id === block.id);
        if (existing !== -1) {
          // Aynı kimlikle tekrar eklenirse çoğaltmak yerine yerinde değiştir.
          state[existing] = { ...block, layout: state[existing].layout };
        } else {
          const placed: Block = layout ? { ...block, layout: clampLayout(layout) } : { ...block, size };
          const after = op.afterId ? state.findIndex((b) => b.id === op.afterId) : -1;
          if (after === -1) state.push(placed);
          else state.splice(after + 1, 0, placed);
          // `size` yalnızca ilk yerleşim ipucudur; kalıcı bilgi `layout`tur.
          state = ensureLayouts(state).map((b) => {
            if (b.id !== block.id) return b;
            return { ...block, layout: b.layout };
          });
          if (layout) state = resolveCollisions(state, new Set([block.id]));
        }
        changed.add(block.id);
        break;
      }
      case "update": {
        const idx = state.findIndex((b) => b.id === op.id);
        const next = idx === -1 ? null : patchBlock(state[idx], op.patch);
        if (!next) {
          skipped++;
          break;
        }
        state[idx] = next;
        state = resolveCollisions(state, new Set([op.id]));
        changed.add(op.id);
        break;
      }
      case "remove": {
        const before = state.length;
        state = state.filter((b) => b.id !== op.id);
        if (state.length === before) skipped++;
        changed.delete(op.id);
        break;
      }
      case "reorder": {
        const named = op.ids.flatMap((id) => state.find((b) => b.id === id) ?? []);
        const ordered = [...new Set([...named, ...state])];
        // Sıra değişince kutular bu sırayla yeniden dizilir (boyutlar korunur).
        const placed: Block[] = [];
        for (const b of ordered) {
          const taken = placed.map((p) => p.layout!);
          placed.push({ ...b, layout: findFreeSpot(taken, b.layout!.w, b.layout!.h) });
        }
        state = placed;
        break;
      }
      case "message": {
        if (message === undefined) message = op.text;
        break;
      }
      default:
        skipped++;
    }
  }

  return { blocks: state, changedIds: [...changed], message, skipped };
}

/** Kullanıcının sürükleme/boyutlandırma sonucunu tek seferde yazar. */
export function applyLayouts(blocks: Block[], layouts: Map<string, NonNullable<Block["layout"]>>): Block[] {
  return blocks.map((b) => {
    const l = layouts.get(b.id);
    return l ? { ...b, layout: clampLayout(l) } : b;
  });
}
