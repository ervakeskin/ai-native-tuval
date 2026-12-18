import { expect, test, type Page } from "@playwright/test";

const NOW = new Date("2026-12-18T10:00:00+03:00");
const block = (page: Page, title: string) => page.getByRole("region", { name: title });
const cells = (page: Page) => page.locator("[data-block]");

async function login(page: Page, name = "deneme") {
  await page.goto("/");
  await page.getByLabel("Kullanıcı adı").fill(name);
  await page.getByRole("button", { name: "Tuvalimi aç" }).click();
}
async function ask(page: Page, text: string) {
  const input = page.getByLabel("Ne yapmak istiyorsun?");
  await input.fill(text);
  await input.press("Enter");
  await expect(input).toBeEnabled();
}
const yes = (page: Page) => page.getByRole("button", { name: "Evet" }).click();
const no = (page: Page) => page.getByRole("button", { name: "Hayır" }).click();

test.beforeEach(async ({ page }, info) => {
  // Her test ayrı bir IP gibi görünsün ki istek sınırına birlikte takılmasınlar.
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `test-${info.testId}-${info.retry}` });
  await page.clock.setFixedTime(NOW);
  // Hava durumu canlı veridir; testte sabit yanıt kullanılır.
  await page.route("https://geocoding-api.open-meteo.com/**", (r) =>
    r.fulfill({ json: { results: [{ name: "İstanbul", latitude: 41, longitude: 29 }] } }),
  );
  await page.route("https://api.open-meteo.com/**", (r) =>
    r.fulfill({
      json: {
        current: { temperature_2m: 11.4, weather_code: 2 },
        daily: {
          time: ["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21"],
          weather_code: [2, 61, 3, 0],
          temperature_2m_max: [12, 10, 9, 13],
          temperature_2m_min: [7, 6, 4, 5],
        },
      },
    }),
  );
});

test("Z1, Z2: giriş yapılır, tuval boştur, kullanıcılar birbirinin tuvalini görmez", async ({ page }) => {
  await login(page, "ayşe");
  await expect(page.getByText("Ne yapmak istiyorsun?")).toBeVisible();
  await expect(cells(page)).toHaveCount(0);
  await ask(page, "İstanbul hava durumu");
  await yes(page);

  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await login(page, "mehmet");
  await expect(page.getByText("Ne yapmak istiyorsun?")).toBeVisible();
  await expect(cells(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await login(page, "Ayşe");
  await expect(block(page, "İstanbul hava durumu")).toContainText("11°");
});

test("Z3, Z4: kutu önce önizlenir; Hayır siler, Evet saklar", async ({ page }) => {
  await login(page);
  await ask(page, "15 Ocak final sınavıma geri sayım koy");
  await expect(page.getByText("Saklayayım mı?")).toBeVisible();
  await expect(block(page, "Final sınavı")).toContainText("Önizleme");

  await no(page);
  await expect(cells(page)).toHaveCount(0);

  // Onaylanmayan önizleme yenilemeden sonra kalmaz.
  await ask(page, "15 Ocak final sınavıma geri sayım koy");
  await page.reload();
  await expect(page.getByText("Ne yapmak istiyorsun?")).toBeVisible();

  // Onay yazarak da verilebilir.
  await ask(page, "15 Ocak final sınavıma geri sayım koy");
  await ask(page, "evet");
  await page.reload();
  await expect(block(page, "Final sınavı")).toBeVisible();
  await expect(page.getByText("Saklayayım mı?")).toHaveCount(0);
});

test("Z5, Z7: sürüklenen ve boyutlandırılan kutu yenilemeden sonra aynı yerdedir", async ({ page }) => {
  await login(page);
  await ask(page, "Final sınavıma geri sayım koy");
  await yes(page);
  const cell = cells(page).first();
  const before = (await cell.boundingBox())!;

  await page.mouse.move(before.x + 60, before.y + 20);
  await page.mouse.down();
  await page.mouse.move(before.x + 460, before.y + 130, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => (await cell.boundingBox())!.x).toBeGreaterThan(before.x + 300);

  await page.waitForTimeout(300);
  const moved = (await cell.boundingBox())!;
  await page.mouse.move(moved.x + moved.width - 6, moved.y + moved.height - 6);
  await page.mouse.down();
  await page.mouse.move(moved.x + moved.width + 200, moved.y + moved.height + 100, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => (await cell.boundingBox())!.width).toBeGreaterThan(moved.width + 100);

  await page.waitForTimeout(300);
  const final = (await cell.boundingBox())!;
  await page.reload();
  await expect(cell).toBeVisible();
  expect(await cell.boundingBox()).toEqual(final);
});

test("Z5: sürüklenen kutunun üzerinden geçtiği kutular yerinde kalır", async ({ page }) => {
  await login(page);
  for (const text of ["Final sınavıma geri sayım koy", "İstanbul hava durumu", "Tokyo'da saat kaç?"]) {
    await ask(page, text);
    await yes(page);
  }
  const place = (i: number) => cells(page).nth(i).boundingBox();
  const [first, second, third] = [await place(0), await place(1), await place(2)];

  // Saati ikinci ve birinci kutunun üzerinden geçirip sol alttaki boşluğa bırak.
  await page.mouse.move(third!.x + 60, third!.y + 20);
  await page.mouse.down();
  await page.mouse.move(second!.x + 60, second!.y + 20, { steps: 10 });
  await page.mouse.move(first!.x + 60, first!.y + 20, { steps: 10 });
  await page.mouse.move(first!.x + 60, first!.y + 290, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await place(2))!.y).toBeGreaterThan(first!.y + 200);
  await page.waitForTimeout(300);
  expect(await place(0)).toEqual(first);
  expect(await place(1)).toEqual(second);

  // Dolu bir yere bırakılırsa yalnızca oradaki kutu aşağı kayar.
  await page.mouse.move(second!.x + 60, second!.y + 20);
  await page.mouse.down();
  await page.mouse.move(first!.x + 60, first!.y + 20, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await place(0))!.y).toBeGreaterThan(first!.y + 100);
  expect((await place(1))!.y).toBe(first!.y);
});

test("Z6: kutu istekle iyileştirilir, menüden büyütülür ve silinir, geri alınır", async ({ page }) => {
  await login(page);
  await ask(page, "Final sınavıma geri sayım koy");
  await yes(page);
  await ask(page, "geri sayıma ilerleme çubuğu ekle");
  await expect(block(page, "Final sınavı").getByRole("progressbar")).toBeVisible();
  await expect(cells(page)).toHaveCount(1);

  const width = (await cells(page).first().boundingBox())!.width;
  await page.getByRole("button", { name: "Kutu menüsü" }).click();
  await page.getByRole("button", { name: "Büyüt" }).click();
  await expect.poll(async () => (await cells(page).first().boundingBox())!.width).toBeGreaterThan(width + 100);

  await page.getByRole("button", { name: "Sil", exact: true }).click();
  await expect(cells(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Geri al" }).click();
  await expect(cells(page)).toHaveCount(1);
});

test("Z9: sunucu hatası, bozuk yanıt ve kopuk bağlantı sayfayı çökertmez", async ({ page }) => {
  await login(page);
  await ask(page, "İstanbul hava durumu");
  await yes(page);
  const alert = page.getByRole("alert").filter({ hasText: /\S/ });

  await page.route("**/api/canvas", (r) => r.fulfill({ status: 500, contentType: "text/html", body: "<h1>500</h1>" }));
  await ask(page, "saat");
  await expect(alert).toContainText("beklenmeyen bir yanıt");

  await page.unroute("**/api/canvas");
  await page.route("**/api/canvas", (r) => r.fulfill({ json: { operations: "bozuk", demo: true } }));
  await ask(page, "saat");
  await expect(alert).toContainText("beklenmeyen bir yanıt");

  await page.unroute("**/api/canvas");
  await page.route("**/api/canvas", (r) => r.abort());
  await ask(page, "saat");
  await expect(alert).toContainText("Sunucuya ulaşılamadı");

  await page.unroute("**/api/canvas");
  await expect(block(page, "İstanbul hava durumu")).toBeVisible();
  await ask(page, "saat");
  await expect(page.getByText("Saklayayım mı?")).toBeVisible();
});

test("görünüm: boş tuval, önizleme ve dolu tuval ekran görüntüsüyle aynı", async ({ page }) => {
  await login(page, "erva");
  await expect(page.getByText("Demo modu")).toBeVisible();
  await expect(page).toHaveScreenshot("bos-tuval.png", { maxDiffPixelRatio: 0.01 });

  await ask(page, "15 Ocak final sınavıma geri sayım koy");
  await page.mouse.move(0, 0);
  await page.waitForTimeout(2200); // vurgu sönsün
  await expect(page).toHaveScreenshot("onizleme.png", { maxDiffPixelRatio: 0.01 });
  await yes(page);

  await ask(page, "geri sayıma ilerleme çubuğu ekle");
  for (const text of [
    "İstanbul hava durumu",
    "Tokyo'da saat kaç?",
    "Bugünkü yapılacaklarım: rapor yaz, markete git, spor",
    "Çalışma saatlerimi grafikte göster",
  ]) {
    await ask(page, text);
    await yes(page);
  }
  await page.mouse.move(0, 0);
  await page.waitForTimeout(2200);
  await expect(page).toHaveScreenshot("dolu-tuval.png", { maxDiffPixelRatio: 0.01 });
});

test("dar ekranda kutular tek sütunda, taşmadan görünür", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await login(page);
  await ask(page, "çalışma programı yap");
  await yes(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.waitForTimeout(2200);
  await page.screenshot({ path: "test-results/mobil.png" });
});
