// Demo videosunu kaydeder: node scripts/record-demo.mjs [adres]
// Önce `npm run build` ve `npm start` gerekir; gerçek model için .env.local kullanılır.
// Her adım ekranda doğrulanır; bir adım tutmazsa kayıt hatayla biter.
import { chromium, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

const url = process.argv[2] ?? "http://localhost:3000";
const out = "demo/tuval-demo.webm";
const size = { width: 1280, height: 720 };
mkdirSync("demo", { recursive: true });

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome" });
const context = await browser.newContext({ viewport: size, locale: "tr-TR", timezoneId: "Europe/Istanbul", colorScheme: "light" });
const page = await context.newPage();

// Kayıtta görünen imleç ve alt yazı (uygulamanın parçası değildir).
await page.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const cursor = document.createElement("div");
    cursor.style.cssText =
      "position:fixed;z-index:9999;width:20px;height:20px;margin:-10px;border-radius:50%;background:#c98a3a88;border:2px solid #c98a3a;pointer-events:none;left:-50px";
    const caption = document.createElement("div");
    caption.id = "demo-caption";
    caption.style.cssText =
      "position:fixed;z-index:9998;left:50%;top:12px;transform:translateX(-50%);background:#1c1b19;color:#fff;font:500 15px system-ui;padding:8px 16px;border-radius:10px;pointer-events:none;white-space:nowrap";
    caption.textContent = sessionStorage.getItem("demo-caption") ?? "";
    caption.hidden = !caption.textContent;
    document.documentElement.append(cursor, caption);
    addEventListener("mousemove", (e) => Object.assign(cursor.style, { left: `${e.clientX}px`, top: `${e.clientY}px` }), true);
  });
});
const pause = (ms) => page.waitForTimeout(ms);
const caption = async (text) => {
  await page.evaluate((t) => {
    sessionStorage.setItem("demo-caption", t);
    const el = document.getElementById("demo-caption");
    el.textContent = t;
    el.hidden = !t;
  }, text);
  await pause(1200);
};

const input = page.getByLabel("Ne yapmak istiyorsun?");
const cells = page.locator("[data-block]");
const bar = page.getByRole("group", { name: "Önizleme onayı" });
const glide = async (target) => {
  const b = await target.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 25 });
  await pause(250);
};
const ask = async (text) => {
  await glide(input);
  await input.click();
  await input.pressSequentially(text, { delay: 45 });
  await pause(400);
  const started = Date.now();
  await input.press("Enter");
  await expect(input).toBeEnabled({ timeout: 58_000 });
  if (await page.getByRole("alert").filter({ hasText: /\S/ }).count()) {
    throw new Error(`"${text}": ${await page.getByRole("alert").first().innerText()}`);
  }
  console.log(`${((Date.now() - started) / 1000).toFixed(1)} sn  ${text}`);
};
const propose = async (text, answer) => {
  const before = await cells.count();
  await ask(text);
  await expect(bar).toBeVisible();
  await pause(2200);
  const button = bar.getByRole("button", { name: answer });
  await glide(button);
  await button.click();
  await expect(cells).toHaveCount(answer === "Evet" ? before + 1 : before);
  await pause(1300);
};

await page.goto(url);
await page.getByLabel("Kullanıcı adı").waitFor();
await page.screencast.start({ path: out, size });

try {
  await caption("Tuval: ihtiyacına göre şekillenen boş sayfa");
  await pause(1000);
  await caption("1 · Giriş");
  await page.getByLabel("Kullanıcı adı").pressSequentially("erva", { delay: 90 });
  const open = page.getByRole("button", { name: "Tuvalimi aç" });
  await glide(open);
  await open.click();
  await caption("2 · Boş tuval: hiçbir hazır kutu yok");
  await expect(cells).toHaveCount(0);
  await pause(1500);

  await caption("3 · Niyetten kutu, sonra \"Saklayayım mı?\"");
  await propose("15 Ocak final sınavıma geri sayım koy", "Evet");
  await propose("İstanbul hava durumu", "Evet");
  await caption("4 · Hayır denince kutu saklanmaz");
  await propose("Tokyo'da saat kaç?", "Hayır");
  await caption("5 · Üçüncü kutu: yapılacaklar");
  await propose("Bugünkü yapılacaklarım: rapor yaz, markete git, spor", "Evet");
  const item = page.getByText(/rapor yaz/i).last();
  await glide(item);
  await item.click();
  await pause(1200);

  await caption("6 · Taşı ve boyutlandır");
  const weather = cells.filter({ hasText: /İstanbul/ }).first();
  const from = await weather.boundingBox();
  await page.mouse.move(from.x + 80, from.y + 20, { steps: 25 });
  await page.mouse.down();
  await page.mouse.move(from.x + 80, from.y + 236, { steps: 45 });
  await page.mouse.up();
  await pause(900);
  const moved = await weather.boundingBox();
  expect(moved.y).toBeGreaterThan(from.y + 100);
  await expect(page.getByText(/final/i).first()).toBeInViewport();
  await page.mouse.move(moved.x + moved.width - 6, moved.y + moved.height - 6, { steps: 25 });
  await page.mouse.down();
  await page.mouse.move(moved.x + moved.width + 200, moved.y + moved.height + 45, { steps: 35 });
  await page.mouse.up();
  await pause(1200);
  expect((await weather.boundingBox()).width).toBeGreaterThan(moved.width + 100);

  await caption("7 · Var olan kutuyu iyileştir");
  await expect(page.getByRole("progressbar"), "çubuk istekten önce olmamalı").toHaveCount(0);
  await ask("geri sayıma ilerleme çubuğu ekle");
  await expect(page.getByRole("progressbar")).toBeInViewport();
  await expect(cells).toHaveCount(3);
  await pause(2500);

  await caption("8 · Kutu sil");
  await ask("yapılacaklar listesini sil");
  await expect(cells).toHaveCount(2);
  await pause(2000);

  await caption("9 · Yenile: kutular aynı yerinde ve boyutunda");
  const before = await weather.boundingBox();
  await page.reload();
  await expect(cells).toHaveCount(2);
  await pause(800);
  expect(await weather.boundingBox()).toEqual(before);
  await pause(3000);
  console.log("Kaydedildi:", out);
} catch (err) {
  await page.screenshot({ path: "demo/hata.png" });
  console.error("Kayıt tamamlanmadı:", err.message);
  process.exitCode = 1;
} finally {
  await page.screencast.stop();
  await browser.close();
}
