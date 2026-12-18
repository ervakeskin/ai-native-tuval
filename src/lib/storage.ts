import { ensureLayouts } from "./layout";
import { blockSchema, normalizeData } from "./schema";
import type { Block } from "./types";

const SESSION_KEY = "tuval:session";
const canvasKey = (user: string) => `tuval:v2:${encodeURIComponent(user)}`;

/* --- Yerel oturum: kullanıcı adı ile giriş. Her ad ayrı bir tuval açar. --- */

/** "  Erva " ve "erva" aynı kullanıcıdır. Geçersizse null döner. */
export function normalizeUser(name: string): string | null {
  const user = name.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr");
  return user.length >= 2 && user.length <= 40 ? user : null;
}

export function loadSession(): string | null {
  try {
    return normalizeUser(localStorage.getItem(SESSION_KEY) ?? "");
  } catch {
    return null;
  }
}

export function saveSession(user: string | null): void {
  try {
    if (user) localStorage.setItem(SESSION_KEY, user);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* gizli mod: oturum yalnızca bu sekmede sürer */
  }
}

/* --- Tuval --- */

/** Kullanıcının tuvalini okur; bozuk ya da eski veri sessizce atlanır. */
export function loadBlocks(user: string): Block[] {
  try {
    const raw = localStorage.getItem(canvasKey(user));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { blocks?: unknown[] };
    const out: Block[] = [];
    for (const item of parsed.blocks ?? []) {
      const res = blockSchema.safeParse(item);
      if (!res.success) continue;
      const data = normalizeData(res.data.type, res.data.data);
      if (data) out.push({ ...res.data, data } as Block);
    }
    return ensureLayouts(out);
  } catch {
    return [];
  }
}

export function saveBlocks(user: string, blocks: Block[]): void {
  try {
    localStorage.setItem(canvasKey(user), JSON.stringify({ blocks }));
  } catch {
    /* kota dolu ya da gizli mod: kaydetmeden devam et */
  }
}
