/**
 * IP başına dakikada 20 istek. Bellek içi olduğu için sunucusuz ortamda her
 * örnek kendi sayacını tutar: kötüye kullanımı yavaşlatır, kesin kota değildir.
 */
const WINDOW_MS = 60_000;
const LIMIT = 20;
const hits = new Map<string, number[]>();

export function allowRequest(key: string, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) return false;
  if (hits.size > 5000) hits.clear();
  hits.set(key, [...recent, now]);
  return true;
}
