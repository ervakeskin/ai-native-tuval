// Golden set'i .env.local içindeki anahtarla gerçek modele karşı çalıştırır.
import { startVitest } from "vitest/node";

if (!process.env.ANTHROPIC_API_KEY && !process.env.GEMINI_API_KEY) {
  console.error("Önce .env.local dosyasına GEMINI_API_KEY ya da ANTHROPIC_API_KEY ekle.");
  process.exit(1);
}
process.env.GOLDEN_LIVE = "1";
const vitest = await startVitest("test", ["golden"], { watch: false, reporters: ["verbose"] });
await vitest?.close();
