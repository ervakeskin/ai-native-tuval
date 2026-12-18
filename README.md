# Tuval — ihtiyacına göre şekillenen sayfa

Tuval, bomboş bir sayfayla açılan **AI-native** bir web uygulamasıdır. Kullanıcı ne istediğini yazdıkça yapay zekâ tuvale kutular (widget'lar) ekler, var olan kutuları günceller ya da siler. Sayfa böylece adım adım kullanıcının ihtiyacına göre faydalı bir araca dönüşür: bir çalışma takvimi, bir yapılacaklar listesi, bir grafik, bir zamanlayıcı…

**Canlı link:** https://ai-native-tuval-seven.vercel.app · **Demo videosu:** https://youtu.be/TlE3pZS5Ny4

| Boş tuval | Önizleme: "Saklayayım mı?" |
|---|---|
| ![Boş tuval](docs/bos-tuval.png) | ![Önizleme](docs/onizleme.png) |

![Beş kutulu dolu tuval](docs/dolu-tuval.png)

## Zorunlu özellikler

| # | Özellik | Nasıl karşılanıyor |
|---|---|---|
| Z1 | Giriş | Kullanıcı adıyla yerel oturum. Her adın tuvali ayrı bir `localStorage` kaydıdır. Parola yoktur: bu bir güvenlik sınırı değil, aynı tarayıcıda tuvalleri ayırma yoludur. |
| Z2 | Boş tuval | İlk girişte yalnızca giriş alanı vardır. |
| Z3 | Niyetten kutu | Yazıyla ya da (Chrome/Edge'de) mikrofonla. |
| Z4 | "Saklayayım mı?" | Yeni kutu kesik çizgili önizleme olarak gelir. Evet/Hayır düğmeyle ya da yazarak. Onaylanmayan kutu kaydedilmez. |
| Z5 | Pin, taşı, boyutlandır | 12 sütunlu serbest ızgara: başlıktan sürükle, sağ alt köşeden boyutlandır ya da "sağa taşı", "büyüt" yaz. |
| Z6 | Düzenle ve sil | Ana giriş alanından ya da kutu menüsündeki "AI ile düzenle" ile. "Geri al" vardır. |
| Z7 | Kalıcılık | Kutular, konumları ve boyutları kullanıcı başına saklanır. |
| Z8 | Canlı yayın | [Vercel](https://ai-native-tuval-seven.vercel.app). |
| Z9 | Hata yönetimi | API hatası, zaman aşımı (45 sn), bozuk çıktı, kota ve kopuk bağlantı için ayrı Türkçe mesajlar. Tuval korunur. |

### İlk sürüme göre yeni eklenenler

Proje, aynı fikrin daha önceki bir tuval ödevinin üzerine kuruldu. Bonus ödev için eklenenler: kullanıcı girişi, önizleme ve onay akışı, sürükleme/boyutlandırma ve sabit konumlar, `countdown`, `weather`, `clock` kutuları, sesli giriş, Gemini desteği, istek sınırı ve zaman aşımı, golden set, Playwright uçtan uca ve ekran görüntüsü testleri.

Fikir, Claude'un sohbet içinde ürettiği etkileşimli widget'lardan geliyor. Tek fark, burada sohbet değil **tuvalin kendisi** ana arayüz.

## AI-native / generative UI nedir?

Klasik uygulamalarda arayüz önceden tasarlanır, kullanıcı o arayüze uyum sağlar. **Generative UI** yaklaşımında arayüz, kullanıcının o anki niyetine göre çalışma anında oluşturulur. **AI-native** bir uygulamada ise yapay zekâ sonradan eklenmiş bir sohbet kutusu değil, uygulamanın nasıl şekilleneceğine karar veren temel parçadır.

Bu projede güvenli ve öngörülebilir bir generative UI için şu ilke izlenir:

- Model **HTML veya JavaScript üretmez**. Yalnızca önceden yazılmış, test edilmiş React bileşenlerinden (kutu tipleri) hangisinin hangi veriyle gösterileceğine karar verir.
- Model tuvali her seferinde **sıfırdan üretmez**. Mevcut durum korunur, model yalnızca küçük **değişiklik işlemleri** (`add`, `update`, `remove`, `reorder`, `message`) döndürür.

## Mimari

```mermaid
flowchart LR
    U([Kullanıcı]) -->|mesaj yazar| UI

    subgraph Tarayıcı
        UI[Canvas bileşeni<br/>kutu dizisi state'i] -->|"POST /api/canvas<br/>{ message, blocks, history }"| NET
        R[reducer<br/>applyOperations] -->|yeni durum| UI
        UI <-->|kaydet / yükle| LS[(localStorage)]
        UI -->|"elle değişiklik<br/>(checkbox, boyut, sil)"| R
    end

    NET{{Route handler<br/>/api/canvas}}
    NET -->|API anahtarı yoksa| MOCK[Demo modu<br/>anahtar kelime eşleme]
    NET -->|"sistem promptu + tuval JSON'u"| C[Gemini ya da Claude]
    C -->|işlem listesi| V[Zod doğrulama<br/>geçersizleri at]
    MOCK --> V
    V -->|"{ operations }"| R
```

1. **Durum:** Tuval, istemcide bir kutu dizisidir ve `localStorage`'a kaydedilir. Veritabanı yoktur.
   ```ts
   type Block = { id: string; type: BlockType; title: string; data: any; layout?: { x: number; y: number; w: number; h: number } };
   ```
2. **Akış:** İstemci, mesajı, güncel kutuları ve son konuşma geçmişini `POST /api/canvas` ile gönderir.
3. **LLM çağrısı (sunucu):** Claude tek bir `apply_canvas_operations` aracıyla (tool use), Gemini JSON modunda çağrılır. İkisi de aynı işlem listesini üretir. Model serbest içerik üretmek yerine katalogdaki bir bileşeni seçer ve parametrelerini doldurur ("decision, not generate").
4. **Doğrulama:** Gelen işlemler sunucuda **Zod** ile doğrulanır. Geçersiz işlemler atlanır; geriye hiç geçerli değişiklik kalmazsa kullanıcı hata mesajı görür. Kutu verisi tipine göre normalize edilir (ör. `javascript:` bağlantıları reddedilir).
5. **Uygulama:** İstemcideki saf `applyOperations` reducer'ı işlemleri sırayla uygular. Değişen kutular kısa süre vurgulanır.
6. **Onay:** Yeni kutular önizleme olarak işaretlenir ve "Evet" denene kadar kaydedilmez.
7. **Elle değişiklikler** (checkbox işaretlemek, kutuyu büyütmek, silmek) de aynı reducer'dan geçer. Böylece sonraki LLM çağrısı güncel durumu görür.

### Klasör yapısı

```
src/
├─ app/
│  ├─ api/canvas/route.ts     # POST: LLM ya da demo; GET: demo modu bilgisi
│  ├─ layout.tsx              # yazı tipleri, tema betiği
│  ├─ page.tsx
│  └─ globals.css             # renk değişkenleri (açık/koyu tema)
├─ components/
│  ├─ App.tsx, Login.tsx      # yerel oturum
│  ├─ Canvas.tsx              # durum, önizleme onayı, geri alma, araç çubuğu
│  ├─ BlockGrid.tsx           # sürükle/boyutlandır (react-grid-layout)
│  ├─ BlockFrame.tsx          # kutu çerçevesi + köşe menüsü
│  ├─ PromptBar.tsx, useSpeech.ts
│  └─ blocks/                 # 12 kutu tipinin React bileşenleri
└─ lib/
   ├─ types.ts                # Block, Operation tipleri
   ├─ schema.ts               # Zod şemaları, parseOperations
   ├─ reducer.ts              # applyOperations (saf fonksiyon)
   ├─ layout.ts               # boş yer bulma, çakışma çözme
   ├─ mock.ts                 # demo modu kuralları
   ├─ storage.ts              # localStorage (try/catch)
   ├─ server/llm.ts           # Claude/Gemini çağrısı, sistem promptu
   └─ __tests__/
e2e/                          # Playwright testleri ve ekran görüntüleri
golden.json                   # 10 niyet ve beklenen kutu tanımları
```

## İşlem formatı

Model yalnızca şu işlemleri üretebilir:

| İşlem | Şekil | Açıklama |
|---|---|---|
| `add` | `{ op: "add", block, afterId? }` | Yeni kutu ekler. `afterId` verilirse o kutunun arkasına. Aynı `id` zaten varsa kopya açmaz, yerinde değiştirir. |
| `update` | `{ op: "update", id, patch }` | `title`, `data` veya `layout`'u (konum/boyut) kısmen günceller. `data` üst seviye anahtar bazında birleştirilir; diziler bütün olarak değişir. |
| `remove` | `{ op: "remove", id }` | Kutuyu siler. |
| `reorder` | `{ op: "reorder", ids }` | Kutuları verilen sıraya koyar; listede olmayanlar sona kalır. |
| `message` | `{ op: "message", text }` | Tuvalin altında küçük bir baloncukta gösterilen kısa açıklama. Yanıt başına en fazla bir tane. |

Örnek yanıt:

```json
{
  "operations": [
    { "op": "update", "id": "calisma-takvimi", "patch": { "data": { "events": [ /* tüm etkinlikler */ ] } } },
    { "op": "message", "text": "\"Veri tabanı vizesi\" takvime eklendi (Per)." }
  ]
}
```

## Kutu tipleri

| Tip | `data` şekli | Not |
|---|---|---|
| `note` | `{ markdown }` | Markdown güvenli render edilir: ham HTML kapalı, görseller gösterilmez. |
| `checklist` | `{ items: [{ id, text, done }] }` | Tıklanınca durum güncellenir ve kaydedilir. |
| `table` | `{ columns: string[], rows: (string\|number)[][] }` | |
| `chart` | `{ kind: "bar"\|"line"\|"pie", unit?, points: [{ label, value }] }` | Recharts |
| `calendar` | `{ events: [{ id, day: "mon"…"sun", time?: "HH:MM", title, note? }] }` | Haftalık görünüm; bugünün sütunu işaretli. |
| `timer` | `{ mode: "countdown"\|"pomodoro", minutes, breakMinutes?, label? }` | Pomodoro modunda odak/mola döngüsü. |
| `code` | `{ language, code }` | Dil etiketi ve kopyala butonu. |
| `kpi` | `{ value, label, change?, unit? }` | `change` yüzde olarak gösterilir. |
| `link-list` | `{ links: [{ title, url, description? }] }` | Yalnızca `http(s)` bağlantılar kabul edilir. |
| `countdown` | `{ target: "YYYY-MM-DDTHH:MM", start?, showProgress?, note? }` | Tarihe geri sayım, isteğe bağlı ilerleme çubuğu. |
| `weather` | `{ city }` | Canlı veri: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, anahtarsız). Şehir adı tarayıcıdan bu servise gider. |
| `clock` | `{ timeZone?, label? }` | |

Her kutunun köşesindeki menüde **AI ile düzenle** (yalnızca o kutuya özel istek), **Büyüt**, **Küçült** ve **Sil** bulunur. Üst araç çubuğunda **Tuvali temizle**, **Geri al** (son işlem grubunu geri alan geçmiş yığını), **JSON dışa aktar**, tema ve çıkış düğmeleri vardır.

## Kurulum

Gereksinim: Node.js 20 veya üzeri.

```bash
npm install
cp .env.example .env.local   # Windows PowerShell: Copy-Item .env.example .env.local
npm run dev
```

Ardından <http://localhost:3000> adresini açın.

### Ortam değişkenleri

| Değişken | Açıklama |
|---|---|
| `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com/apikey) anahtarı. Ücretsiz katmanı vardır. |
| `GEMINI_MODEL` | Varsayılan `gemini-3.5-flash-lite`. |
| `GEMINI_API_KEY_2` … `_5` | İsteğe bağlı, başka Google projelerinin anahtarları. Öncekinin kotası dolunca (429) denenir. Aynı projenin anahtarları aynı kotayı paylaşır. |
| `GEMINI_FALLBACK_MODEL` | Model yoğunsa (5xx) ya da 12 sn yanıt vermezse sırayla denenecek modeller. Varsayılan `gemini-3.1-flash-lite,gemini-3.8-flash`. |
| `ANTHROPIC_API_KEY` | Claude anahtarı (ücretli). |
| `ANTHROPIC_MODEL` | Varsayılan `claude-opus-5-5`. |
| `ANTHROPIC_EFFORT` | `low` / `medium` / `high` / `none`. Varsayılan `low`. Effort desteklemeyen modelde `none`. |
| `LLM_PROVIDER` | İki anahtar da varsa `claude` ya da `gemini`. Varsayılan `claude`. |

Anahtarlar yalnızca sunucudaki route handler'da okunur, istemci paketine girmez. Google, ücretsiz katmandaki içeriği ürünlerini geliştirmek için kullanabilir; tuvale hassas bilgi yazmayın.

### Sorgu başına maliyet (tahmini)

Sorgu başına yaklaşık 3.000 girdi ve 600 çıktı token'ı varsayımıyla; ölçüm değildir, dolu tuvalde artar.

| Model | 1M token fiyatı (girdi / çıktı) | Sorgu başına |
|---|---|---|
| Gemini (üç model de), ücretsiz katman | 0 | 0 $ |
| Gemini 3.5 Flash-Lite, ücretli | 0,30 $ / 2,50 $ | ≈ 0,0024 $ |
| Gemini 3.8 Flash, ücretli | 0,75 $ / 3,75 $ (1 Ocak 2027'den itibaren 1,50 $ / 7,50 $) | ≈ 0,005 $ (sonra ≈ 0,009 $) |
| Claude Opus 5.5 | 4 $ / 20 $ | ≈ 0,024 $ |

### Vercel'de yayınlama

Uygulama bir sunucu ucu (`/api/canvas`) kullandığı için GitHub Pages'te çalışmaz.

1. Repoyu GitHub'a gönder, [vercel.com/new](https://vercel.com/new) adresinden içe aktar. Ek ayar gerekmez.
2. Project Settings → Environment Variables bölümüne `GEMINI_API_KEY` ekle ve yeniden dağıt.

Canlı uç herkese açıktır. IP başına dakikada 20 istek sınırı vardır ama bellek içidir ve kesin kota sağlamaz; ücretli anahtar kullanıyorsan sağlayıcı panelinden harcama sınırı koy.

### Demo modu

Hiç anahtar yoksa "Demo modu" rozeti görünür ve kutular bir dil modeliyle değil, `src/lib/mock.ts` içindeki anahtar kelime kurallarıyla üretilir. Anladıkları: geri sayım, hava durumu, yapılacaklar, pomodoro, `not: …`, saat, grafik, bağlantı, çalışma programı; düzenleme için büyüt, küçült, taşı, sil, ilerleme çubuğu, listeye ekle. Grafik ve çalışma programı örnek veriyle gelir.

### Komutlar

| Komut | Açıklama |
|---|---|
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Üretim derlemesi |
| `npm test` | Vitest birim testleri ve golden set (demo modu) |
| `npm run test:golden` | Golden set'i `.env.local` anahtarıyla gerçek modele karşı çalıştırır |
| `npm run test:e2e` | Playwright (önce `npm run build`; kurulu Chrome'u kullanır) |
| `npm run lint` | ESLint |

## Testler

| Test | Sonuç (18 Aralık 2026) |
|---|---|
| Birim testleri (reducer, yerleşim, doğrulama, bozuk çıktı, anahtar/model yedekleme) | 29/29 geçti |
| Golden set, demo modu | 10/10 geçti |
| Golden set, gerçek model (Gemini, ücretsiz katman) | 10/10 geçti |
| Playwright: Z1–Z7 ve Z9, mobil, 3 ekran görüntüsü karşılaştırması | 8/8 geçti |

- **Determinizm:** Model adı, istem ve şema sabittir; Gemini `temperature: 0` ile çağrılır. Claude Opus 5.5 bu parametreyi kabul etmediği için ona gönderilmez. `temperature: 0` bile birebir aynı çıktıyı garanti etmez; bu yüzden gerçek model testi metnin tamamını değil, kutu tipini, şemayı ve tarih/şehir gibi nesnel alanları denetler.
- **Golden set:** [`golden.json`](golden.json) 10 niyet ve beklenen tanımı içerir. Saat `2026-12-18T10:00` olarak sabittir.
- **Ekran görüntüsü:** `toHaveScreenshot`, sabit saat ve sabit hava durumu yanıtıyla. Referanslar Windows'ta üretildi; başka işletim sisteminde `npx playwright test --update-snapshots` gerekir.

## Örnek senaryo

Aşağıdaki akışı demo modunda `npm test` doğrular. Gerçek model aynı işlem biçimini kullanır ama başlık ve içerik farklı olabilir. Yeni kutular her adımda "Evet" ile saklanır.

**1. "Bu hafta vizelerim var, çalışma planı yapmak istiyorum"**
→ Tuvale bir **takvim** (`calisma-takvimi`, haftalık sınav ve tekrar oturumları) ve bir **checklist** (`vize-listesi`, hazırlık maddeleri) eklenir. Giriş alanı ekranın altına iner.

```json
[
  { "op": "add", "block": { "id": "calisma-takvimi", "type": "calendar", "title": "Vize haftası takvimi", "size": "lg", "data": { "events": [ { "day": "tue", "time": "09:30", "title": "Algoritmalar vizesi" } ] } } },
  { "op": "add", "block": { "id": "vize-listesi", "type": "checklist", "title": "Vize hazırlık listesi", "data": { "items": [ { "text": "Algoritmalar: ders notlarını özetle", "done": false } ] } } },
  { "op": "message", "text": "Haftalık bir takvim ve hazırlık listesi oluşturdum." }
]
```

Kullanıcı listedeki bir maddeyi işaretler. Bu değişiklik duruma yazılır.

**2. "Veri tabanı vizesi perşembe, onu da ekle"**
→ Yeni kutu açılmaz; var olan takvim **güncellenir** (perşembeye "Veri Tabanı vizesi" eklenir). İşaretlenen madde korunur. Değişen kutular kısa süre vurgulanır.

```json
[
  { "op": "update", "id": "calisma-takvimi", "patch": { "data": { "events": [ "…mevcut etkinlikler…", { "day": "thu", "time": "10:00", "title": "Veri tabanı vizesi" } ] } } },
  { "op": "message", "text": "\"Veri tabanı vizesi\" takvime eklendi (Per)." }
]
```

**3. "Hangi derse ne kadar çalıştığımı grafikte göster"**
→ Bir **bar grafik** (`calisma-suresi`) eklenir.

```json
[
  { "op": "add", "block": { "id": "calisma-suresi", "type": "chart", "title": "Derslere ayrılan çalışma süresi", "size": "md", "data": { "kind": "bar", "unit": "saat", "points": [ { "label": "Algoritmalar", "value": 6 }, { "label": "Veri Tabanı", "value": 4.5 } ] } } }
]
```

**4. "Takvime gerek yok artık"**
→ Takvim **silinir**, diğer kutular yerinde kalır. Fikir değişirse **Geri al** ile takvim geri gelir.

```json
[
  { "op": "remove", "id": "calisma-takvimi" },
  { "op": "message", "text": "\"Vize haftası takvimi\" kutusunu kaldırdım." }
]
```

## Güvenlik notları

- API anahtarı yalnızca sunucudaki route handler içinde okunur; istemci paketine girmez.
- Model serbest HTML/JS üretemez; yalnızca kutu tiplerinin verisini doldurur.
- Tüm işlemler ve kutu verileri Zod ile doğrulanır; geçersiz olanlar atlanır.
- Markdown, `react-markdown` ile ham HTML kapalıyken render edilir; bağlantılar `noopener noreferrer` ile yeni sekmede açılır.
- `localStorage`'dan okunan veri de yeniden doğrulanır; bozuk kayıt uygulamayı çökertmez.

## Sorun giderme

**"Failed to load SWC binary for win32/x64"**: Bazı Windows makinelerinde Uygulama Denetimi (Smart App Control / WDAC), Next.js'in yerel derleyici dosyasını engelleyebilir. Bu durumda Next'in WASM derleyicisi (projede isteğe bağlı bağımlılık olarak kurulu) webpack ile kullanılabilir:

```bash
npm run dev:wasm
npm run build:wasm
```

Bu komutlar Next.js'in dahili `NEXT_TEST_WASM_DIR` değişkenini kullanır; yalnızca bu engelle karşılaşırsanız gerekir.
