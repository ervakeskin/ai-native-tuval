import { COLS } from "./layout";
import { DAY_LABELS, slugify, type Day } from "./schema";
import type { Block, BlockType, Operation } from "./types";

/**
 * Demo modu: API anahtarı yokken anahtar kelimelere göre, kurallarla üretilmiş
 * işlemler döndürür. Gerçek modelle aynı işlem formatını kullandığı için
 * istemci iki modu ayırt etmez. Aynı girdi + aynı `now` her zaman aynı çıktıyı
 * verir; golden set testleri buna dayanır.
 */

const TYPE_WORDS: [BlockType, RegExp][] = [
  ["countdown", /geri say/],
  ["chart", /grafi|çizelge/],
  ["calendar", /takvim|program/],
  ["checklist", /liste|yapılacak|todo/],
  ["weather", /hava/],
  ["timer", /zamanlayıcı|pomodoro|kronometre/],
  ["link-list", /bağlantı|link/],
  ["clock", /saat/],
  ["note", /(^|\s)not(u|un|a|lar|ları)?(\s|$)/],
];

const MONTHS = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"];

const DAY_WORDS: [Day, RegExp][] = [
  ["mon", /pazartesi/],
  ["tue", /salı/],
  ["wed", /çarşamba/],
  ["thu", /perşembe/],
  ["sat", /cumartesi/],
  ["fri", /cuma/],
  ["sun", /pazar/],
];

const ZONES: [RegExp, string, string][] = [
  [/tokyo/, "Asia/Tokyo", "Tokyo"],
  [/new york/, "America/New_York", "New York"],
  [/londra/, "Europe/London", "Londra"],
  [/berlin/, "Europe/Berlin", "Berlin"],
];

const pad = (n: number) => String(n).padStart(2, "0");
const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase("tr") + s.slice(1);
const say = (text: string): Operation => ({ op: "message", text });

function uniqueId(base: string, blocks: Block[]): string {
  const taken = new Set(blocks.map((b) => b.id));
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  return id;
}

/** "15 ocak", "3 gün sonra", "yarın", "yılbaşı" -> hedef tarih. Bulunamazsa null. */
function parseDate(m: string, now: Date): Date | null {
  const at = (y: number, mo: number, d: number, h = 9, min = 0) => new Date(y, mo, d, h, min);
  const clock = m.match(/(\d{1,2})[:.](\d{2})/);
  const [h, min] = clock ? [Number(clock[1]), Number(clock[2])] : [9, 0];
  const [y, mo, d] = [now.getFullYear(), now.getMonth(), now.getDate()];

  if (/yılbaşı/.test(m)) return at(y + 1, 0, 1, 0);
  const rel = m.match(/(\d+)\s*(gün|hafta)/);
  if (rel) return at(y, mo, d + Number(rel[1]) * (rel[2] === "hafta" ? 7 : 1), h, min);
  if (/yarın/.test(m)) return at(y, mo, d + 1, h, min);
  const abs = m.match(new RegExp(`(\\d{1,2})\\s*(${MONTHS.join("|")})`));
  if (abs) {
    const month = MONTHS.indexOf(abs[2]);
    const date = at(y, month, Number(abs[1]), h, min);
    return date < now ? at(y + 1, month, Number(abs[1]), h, min) : date;
  }
  return null;
}

/** Var olan bir kutuya uygulanabilecek istekler. Eşleşme yoksa null. */
function editOps(m: string, target: Block, blocks: Block[]): Operation[] | null {
  const { y, w, h } = target.layout ?? { y: 0, w: 4, h: 4 };
  const patch = (layout: Partial<NonNullable<Block["layout"]>>, text: string): Operation[] => [
    { op: "update", id: target.id, patch: { layout } },
    say(text),
  ];
  const t = `"${target.title}"`;

  if (/(^|\s)sil(\s|$|er|in)|kaldır|gerek yok|istemiyorum/.test(m)) {
    return [{ op: "remove", id: target.id }, say(`${t} kutusunu kaldırdım.`)];
  }
  if (/büyüt|genişlet/.test(m)) return patch({ w: w + 2, h: h + 1 }, `${t} büyütüldü.`);
  if (/küçült|daralt/.test(m)) return patch({ w: w - 2, h: h - 1 }, `${t} küçültüldü.`);
  if (/taşı|(^|\s)al(\s|$)/.test(m)) {
    if (/sağ/.test(m)) return patch({ x: COLS - w }, `${t} sağa taşındı.`);
    if (/sol/.test(m)) return patch({ x: 0 }, `${t} sola taşındı.`);
    if (/üst|yukarı/.test(m)) return patch({ y: 0 }, `${t} yukarı taşındı.`);
    if (/alt|aşağı/.test(m)) {
      const bottom = Math.max(y, ...blocks.map((b) => (b.layout ? b.layout.y + b.layout.h : 0)));
      return patch({ y: bottom }, `${t} aşağı taşındı.`);
    }
  }
  if (target.type === "countdown" && /ilerleme|çubu/.test(m)) {
    return [
      { op: "update", id: target.id, patch: { data: { showProgress: true } } },
      say("Geri sayıma ilerleme çubuğu ekledim."),
    ];
  }
  if (target.type === "chart" && /pasta|çizgi|sütun|çubuk/.test(m)) {
    const kind = /pasta/.test(m) ? "pie" : /çizgi/.test(m) ? "line" : "bar";
    return [{ op: "update", id: target.id, patch: { data: { kind } } }, say("Grafik türünü değiştirdim.")];
  }
  if (target.type === "checklist" && /ekle/.test(m)) {
    const text = m
      .replace(/["“”]/g, "")
      .replace(/(yapılacaklar\s+)?listeye|listesine|maddesi(ni)?|bunu da|onu da|ekle(r misin)?/g, " ")
      .replace(/\s+/g, " ")
      .replace(/^[\s,:]+|[\s,:.]+$/g, "");
    if (text) {
      const items = [...(target.data?.items ?? []), { text: capitalize(text), done: false }];
      return [{ op: "update", id: target.id, patch: { data: { items } } }, say(`Listeye "${capitalize(text)}" ekledim.`)];
    }
  }
  const rename = m.match(/(?:başlığı(?:nı)?|adı(?:nı)?)\s+["“]?(.+?)["”]?\s+yap/);
  if (rename) return [{ op: "update", id: target.id, patch: { title: capitalize(rename[1]) } }, say("Başlığı değiştirdim.")];
  return null;
}

/** "15 Ocak final sınavıma geri sayım koy" -> başlık. */
function countdownTitle(m: string): string {
  if (/yılbaşı/.test(m)) return "Yılbaşı";
  if (/final/.test(m)) return "Final sınavı";
  if (/vize/.test(m)) return "Vize sınavı";
  if (/doğum günü/.test(m)) return "Doğum günü";
  if (/teslim|ödev/.test(m)) return "Ödev teslimi";
  if (/tatil/.test(m)) return "Tatil";
  return "Geri sayım";
}

function createOps(message: string, m: string, blocks: Block[], now: Date): Operation[] | null {
  const add = (block: Omit<Block, "id"> & { id: string }, text: string): Operation[] => [
    { op: "add", block: { ...block, id: uniqueId(block.id, blocks) } },
    say(text),
  ];

  if (/geri say|kaç gün kaldı/.test(m)) {
    const date = parseDate(m, now);
    const target = date ?? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14, 9);
    return add(
      {
        id: slugify(`${countdownTitle(m)} geri sayim`),
        type: "countdown",
        title: countdownTitle(m),
        size: "sm",
        data: { target: isoLocal(target), start: isoLocal(now), showProgress: /ilerleme|çubuk/.test(m) },
      },
      date ? "Geri sayımı hazırladım." : "Tarih yazmadığın için iki hafta sonrasını hedefledim.",
    );
  }

  if (/hava/.test(m)) {
    const before = message.match(/([\p{L}]+)(?:['’]\p{L}+)?\s+(?:için\s+)?hava/iu)?.[1] ?? "";
    const city = /^(|bugün|yarın|bugünkü|yarınki|bana|bir|güncel|için)$/.test(before.toLocaleLowerCase("tr"))
      ? "İstanbul"
      : capitalize(before);
    return add(
      { id: slugify(`hava ${city}`), type: "weather", title: `${city} hava durumu`, size: "sm", data: { city } },
      `${city} için güncel hava durumunu getirdim.`,
    );
  }

  if (/grafi|çizelge|chart/.test(m)) {
    return add(
      {
        id: "calisma-suresi",
        type: "chart",
        title: "Derslere ayrılan çalışma süresi",
        size: "md",
        data: {
          kind: /pasta/.test(m) ? "pie" : /çizgi/.test(m) ? "line" : "bar",
          unit: "saat",
          points: [
            { label: "Algoritmalar", value: 6 },
            { label: "Veri Tabanı", value: 4.5 },
            { label: "Fizik", value: 3 },
            { label: "İngilizce", value: 1.5 },
          ],
        },
      },
      "Örnek çalışma saatleriyle bir grafik hazırladım.",
    );
  }

  if (/pomodoro|zamanlayıcı|kronometre/.test(m)) {
    const minutes = Number(m.match(/(\d+)\s*(?:dk|dakika)/)?.[1] ?? 25);
    const pomodoro = /pomodoro/.test(m);
    return add(
      {
        id: pomodoro ? "pomodoro" : "zamanlayici",
        type: "timer",
        title: pomodoro ? "Pomodoro" : "Zamanlayıcı",
        size: "sm",
        data: { mode: pomodoro ? "pomodoro" : "countdown", minutes },
      },
      `${minutes} dakikalık zamanlayıcı hazır.`,
    );
  }

  const url = message.match(/https?:\/\/[^\s,]+/)?.[0];
  if (url) {
    return add(
      { id: "baglantilar", type: "link-list", title: "Bağlantılar", size: "sm", data: { links: [{ title: new URL(url).hostname, url }] } },
      "Bağlantıyı kutuya koydum.",
    );
  }

  if (/(^|\s)not(\s|:|$)/.test(m)) {
    const text = message.includes(":") ? message.slice(message.indexOf(":") + 1).trim() : "";
    return add(
      { id: "not", type: "note", title: "Not", size: "sm", data: { markdown: text || "_Not boş. Ne yazmamı istersin?_" } },
      "Notu hazırladım.",
    );
  }

  if (/saat/.test(m)) {
    const zone = ZONES.find(([re]) => re.test(m));
    return add(
      {
        id: slugify(`saat ${zone?.[2] ?? ""}`),
        type: "clock",
        title: zone ? `${zone[2]} saati` : "Saat",
        size: "sm",
        data: zone ? { timeZone: zone[1], label: zone[2] } : {},
      },
      "Saati hazırladım.",
    );
  }

  if (/liste|yapılacak|todo/.test(m)) {
    const listed = message.includes(":") ? message.slice(message.indexOf(":") + 1).split(",").map((s) => s.trim()).filter(Boolean) : [];
    return add(
      {
        id: "yapilacaklar",
        type: "checklist",
        title: /bugün/.test(m) ? "Bugünün yapılacakları" : "Yapılacaklar",
        size: "sm",
        data: { items: listed.length ? listed.map(capitalize) : ["İlk görevi yaz", "Önceliklendir", "Bitirince işaretle"] },
      },
      listed.length ? "Listeni hazırladım." : 'Örnek bir liste açtım. "Listeye … ekle" diyerek doldurabilirsin.',
    );
  }

  if (/program|plan|vize|sınav|takvim/.test(m)) {
    const ops: Operation[] = [];
    if (!blocks.some((b) => b.type === "calendar")) {
      ops.push({
        op: "add",
        block: {
          id: "calisma-takvimi",
          type: "calendar",
          title: "Vize haftası takvimi",
          size: "lg",
          data: {
            events: [
              { id: "algo-tekrar", day: "mon", time: "19:00", title: "Algoritmalar tekrar" },
              { id: "algo-vize", day: "tue", time: "09:30", title: "Algoritmalar vizesi" },
              { id: "fizik-tekrar", day: "tue", time: "20:00", title: "Fizik soru çözümü" },
              { id: "fizik-vize", day: "wed", time: "13:30", title: "Fizik vizesi" },
              { id: "ing-vize", day: "fri", time: "11:00", title: "İngilizce vizesi" },
            ],
          },
        },
      });
    }
    if (!blocks.some((b) => b.type === "checklist")) {
      ops.push({
        op: "add",
        block: {
          id: "vize-listesi",
          type: "checklist",
          title: "Vize hazırlık listesi",
          size: "sm",
          data: {
            items: [
              { id: "algo-notlar", text: "Algoritmalar: ders notlarını özetle", done: false },
              { id: "algo-soru", text: "Algoritmalar: geçmiş yıl sorularını çöz", done: false },
              { id: "fizik-formul", text: "Fizik: formül kağıdı hazırla", done: false },
              { id: "ing-kelime", text: "İngilizce: kelime listesini tekrar et", done: false },
            ],
          },
        },
      });
    }
    if (!ops.length) return [say("Takvim ve liste zaten tuvalde; bir değişiklik yazarsan güncellerim.")];
    return [...ops, say("Örnek bir haftalık takvim ve hazırlık listesi hazırladım.")];
  }
  return null;
}

export function mockOperations(message: string, blocks: Block[], focusId?: string, now = new Date()): Operation[] {
  const m = message.toLocaleLowerCase("tr");
  const lastOf = (type: BlockType) => blocks.findLast((b) => b.type === type);

  // Kutu menüsünden gelen istek: yalnızca o kutu.
  if (focusId) {
    const target = blocks.find((b) => b.id === focusId);
    if (!target) return [say("Bu kutu artık tuvalde yok.")];
    return (
      editOps(m, target, blocks) ?? [
        say('Demo modunda kutuya "büyüt", "küçült", "sağa taşı", "sil" veya "başlığı … yap" diyebilirsin.'),
      ]
    );
  }

  // "Veri tabanı vizesi perşembe, onu da ekle" -> var olan takvimi güncelle.
  const calendar = lastOf("calendar");
  const day = DAY_WORDS.find(([, re]) => re.test(m));
  if (calendar && day && !/sil|kaldır/.test(m)) {
    const raw = m
      .replace(/,?\s*(onu|bunu) da ekle|takvime|ekle|(^|\s)(günü|saat)(?=\s|,|$)|\d{1,2}[:.]\d{2}['’]?(da|de|ta|te)?/g, " ")
      .replace(new RegExp(`${day[1].source}(ye|ya|e|a|ye|yi|ı|i)?`), " ")
      .replace(/\s+/g, " ")
      .replace(/^[\s,]+|[\s,.]+$/g, "");
    const title = capitalize(raw) || "Yeni etkinlik";
    const time = m.match(/(\d{1,2})[:.](\d{2})/);
    const event = { day: day[0], time: time ? `${time[1]}:${time[2]}` : undefined, title };
    return [
      { op: "update", id: calendar.id, patch: { data: { events: [...(calendar.data?.events ?? []), event] } } },
      say(`"${title}" takvime eklendi (${DAY_LABELS[day[0]]}).`),
    ];
  }

  // Adı geçen kutuyu bul, uygun bir düzenleme varsa uygula.
  const named =
    blocks.findLast((b) => m.includes(b.title.toLocaleLowerCase("tr"))) ??
    TYPE_WORDS.filter(([, re]) => re.test(m)).map(([type]) => lastOf(type)).find(Boolean);
  if (named) {
    const ops = editOps(m, named, blocks);
    if (ops) return ops;
  }
  if (/(^|\s)sil(\s|$)|kaldır|gerek yok/.test(m)) {
    return [say(blocks.length ? "Hangi kutuyu sileceğimi anlayamadım. Kutunun adını yazar mısın?" : "Tuval zaten boş.")];
  }

  return (
    createOps(message, m, blocks, now) ?? [
      say(
        'Demo modundayım. Şunları deneyebilirsin: "geri sayım", "hava durumu", "yapılacaklar", "pomodoro", "not: …", "saat", "grafik", "program".',
      ),
    ]
  );
}
