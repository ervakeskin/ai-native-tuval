import Anthropic from "@anthropic-ai/sdk";
import { ApiError, GoogleGenAI, ThinkingLevel } from "@google/genai";
import { BLOCK_TYPES, type CanvasRequest } from "@/lib/types";

/* Bu dosya yalnızca sunucuda (route handler içinde) kullanılır.
   API anahtarı istemciye hiçbir zaman gönderilmez. */

const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";
// Üçünün de ücretsiz katmanı var; lite modeller bu iş için yeterli ve belirgin hızlı.
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_GEMINI_FALLBACK = "gemini-3.1-flash-lite,gemini-3.8-flash";
/** Route'un maxDuration sınırından (60 sn) önce düzgün bir hata dönebilmek için. */
const TIMEOUT_MS = 45_000;
/** Yedeği varken tek bir Gemini denemesine ayrılan süre. */
const ATTEMPT_MS = 12_000;
const TOOL_NAME = "apply_canvas_operations";

/** Sunucu tarafı yedek modele geçişi (refusal fallback) destekleyen modeller. */
const FALLBACK_CAPABLE = new Set(["claude-opus-5-5", "claude-opus-5", "claude-fable-5-2", "claude-fable-5-1", "claude-sonnet-5-5"]);

type Provider = "claude" | "gemini";

/** Hangi anahtar varsa o sağlayıcı; ikisi de varsa Claude (LLM_PROVIDER ile değişir). */
export function activeProvider(): Provider | null {
  const keys = { claude: process.env.ANTHROPIC_API_KEY?.trim(), gemini: process.env.GEMINI_API_KEY?.trim() };
  const preferred = process.env.LLM_PROVIDER?.trim();
  if ((preferred === "claude" || preferred === "gemini") && keys[preferred]) return preferred;
  return keys.claude ? "claude" : keys.gemini ? "gemini" : null;
}

export function isDemoMode(): boolean {
  return activeProvider() === null;
}

/** Model çıktısı işlem listesi olarak okunamadığında. */
export class BadOutputError extends Error {}

export const SYSTEM_PROMPT = `Sen bir "tuval düzenleyicisisin". Kullanıcının önünde başlangıçta boş olan bir tuval var. Tuval, önceden tanımlı tiplerde kutulardan (widget) oluşur. Görevin, kullanıcının ihtiyacına göre tuvali EN AZ değişiklikle iyileştirmek.

Kurallar:
- Tuvali her seferinde sıfırdan kurma. Yalnızca gereken değişiklik işlemlerini gönder.
- Var olan bir kutu isteğe uyuyorsa yeni kutu açma; onu "update" ile güncelle.
- Kullanıcı bir şeye artık gerek olmadığını söylerse "remove" kullan.
- Tuvali sade tut. Gereksiz kutu ekleme, ilgisiz içerik üretme.
- Kutu kimlikleri kısa, küçük harfli ve anlamlı olsun ("ders-programi", "vize-listesi" gibi).
- Her yanıtta en fazla bir kısa "message" işlemi olsun (1-2 cümle, ne yaptığını söyler).
- Kullanıcı Türkçe yazarsa tüm içerik Türkçe olsun.
- Kullanıcının elle yaptığı değişiklikler (işaretlenmiş maddeler vb.) mevcut durumda görünür; bunları koru.
- Kullanıcı kutu türünü söylerse ona uy: "not al" → note, "liste" / "yapılacaklar" → checklist.
- Özel adları Türkçe harfleriyle yaz ("Istanbul" değil "İstanbul").
- Asla HTML veya JavaScript üretme. Sadece aşağıdaki kutu tiplerini veriyle doldur.
- Sadece soru soruyorsan bile cevabını bir "message" işlemi olarak gönder.
- Bilmediğin kişisel verileri uydurma. Örnek veri koyduysan bunu "message" içinde söyle.
- Yeni kutular kullanıcıya önce önizleme olarak gösterilir ve "Saklayayım mı?" diye sistem sorar; bunu sen sorma.
- "yarın", "15 Ocak" gibi tarihleri <simdi> etiketindeki yerel saate göre hesapla; geçmişte kalan tarihleri gelecek yıla al.

İşlemler:
- {"op":"add","block":{"id","type","title","size"?,"data"},"afterId"?}
- {"op":"update","id","patch":{"title"?,"data"?,"layout"?}}  -> data üst seviye anahtar bazında birleştirilir; bir diziyi değiştirirken dizinin TAMAMINI gönder.
- {"op":"remove","id"}
- {"op":"reorder","ids":[...]}
- {"op":"message","text"}

Yerleşim: Eklerken "size" ver: "sm" (dar), "md" (orta), "lg" (tam genişlik). Takvim ve geniş tablolar için "lg" uygundur; yeri sistem bulur.
Var olan kutuyu taşımak ya da büyütüp küçültmek için patch.layout kullan: {"x","y","w","h"} alanlarından yalnızca değişenler. Tuval 12 sütundur (x: 0-11, w: 3-12); y ve h satırdır (h en az 3, bir satır yaklaşık 54 piksel).

Kutu tipleri ve data şekilleri:
- note: {"markdown": string}  (Markdown; HTML yok)
- checklist: {"items": [{"id": string, "text": string, "done": boolean}]}
- table: {"columns": string[], "rows": (string|number)[][]}
- chart: {"kind": "bar"|"line"|"pie", "unit"?: string, "points": [{"label": string, "value": number}]}
- calendar: {"events": [{"id": string, "day": "mon"|"tue"|"wed"|"thu"|"fri"|"sat"|"sun", "time"?: "HH:MM", "title": string, "note"?: string}]}  (haftalık görünüm)
- timer: {"mode": "countdown"|"pomodoro", "minutes": number, "breakMinutes"?: number, "label"?: string}
- code: {"language": string, "code": string}
- kpi: {"value": string|number, "label": string, "change"?: number (yüzde), "unit"?: string}
- link-list: {"links": [{"title": string, "url": "https://...", "description"?: string}]}
- countdown: {"target": "YYYY-MM-DDTHH:MM", "start"?: "YYYY-MM-DDTHH:MM" (şu an), "showProgress"?: boolean (ilerleme çubuğu; yalnızca kullanıcı isterse true gönder), "note"?: string}  (belirli bir tarihe geri sayım; dakika sayacı için timer kullan)
- weather: {"city": string}  (veriyi kutu kendisi canlı çeker; sıcaklık uydurma)
- clock: {"timeZone"?: IANA adı, ör. "Asia/Tokyo", "label"?: string}`;

const CLAUDE_SUFFIX = `\n\nÇıktı: Her zaman ${TOOL_NAME} aracını tam bir kez çağır.`;
const GEMINI_SUFFIX = `\n\nÇıktı: Yalnızca şu biçimde tek bir JSON nesnesi döndür: {"operations": [ ... ]}`;

const blockJsonSchema = {
  type: "object",
  properties: {
    id: { type: "string", description: "Kısa, anlamlı kebab-case kimlik" },
    type: { type: "string", enum: [...BLOCK_TYPES] },
    title: { type: "string" },
    size: { type: "string", enum: ["sm", "md", "lg"] },
    data: { type: "object", description: "Tipe özgü veri; şekiller sistem talimatında" },
  },
  required: ["id", "type", "title", "data"],
} as const;

export const CANVAS_TOOL: Anthropic.Tool = {
  name: TOOL_NAME,
  description:
    "Tuvale uygulanacak değişiklik işlemlerinin listesi. İşlemler sırayla uygulanır. Yalnızca gereken en küçük değişiklik kümesini gönder.",
  input_schema: {
    type: "object",
    properties: {
      operations: {
        type: "array",
        items: {
          anyOf: [
            {
              type: "object",
              properties: { op: { const: "add" }, block: blockJsonSchema, afterId: { type: "string" } },
              required: ["op", "block"],
            },
            {
              type: "object",
              properties: {
                op: { const: "update" },
                id: { type: "string" },
                patch: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    data: { type: "object" },
                    layout: {
                      type: "object",
                      properties: {
                        x: { type: "integer" },
                        y: { type: "integer" },
                        w: { type: "integer" },
                        h: { type: "integer" },
                      },
                    },
                  },
                },
              },
              required: ["op", "id", "patch"],
            },
            {
              type: "object",
              properties: { op: { const: "remove" }, id: { type: "string" } },
              required: ["op", "id"],
            },
            {
              type: "object",
              properties: { op: { const: "reorder" }, ids: { type: "array", items: { type: "string" } } },
              required: ["op", "ids"],
            },
            {
              type: "object",
              properties: { op: { const: "message" }, text: { type: "string" } },
              required: ["op", "text"],
            },
          ],
        },
      },
    },
    required: ["operations"],
  },
};

function buildUserContent({ message, blocks, history, focusId, now }: CanvasRequest): string {
  const parts: string[] = [];
  if (now) {
    const weekday = new Date(`${now}:00Z`).toLocaleDateString("tr-TR", { weekday: "long", timeZone: "UTC" });
    parts.push(`<simdi>${now} (${weekday})</simdi>`);
  }
  if (history.length) {
    parts.push(
      "<onceki_konusma>\n" +
        history.map((t) => `${t.role === "user" ? "Kullanıcı" : "Sen"}: ${t.text}`).join("\n") +
        "\n</onceki_konusma>",
    );
  }
  parts.push(`<mevcut_tuval>\n${JSON.stringify(blocks)}\n</mevcut_tuval>`);
  if (focusId) {
    parts.push(
      `Bu istek yalnızca kimliği "${focusId}" olan kutuyla ilgilidir. Mümkünse yalnızca o kutuyu değiştir.`,
    );
  }
  parts.push(`<istek>\n${message}\n</istek>`);
  return parts.join("\n\n");
}

/**
 * Claude'u tool use ile çağırır ve aracın ham `operations` dizisini döndürür.
 * Doğrulama çağıran tarafta (parseOperations) yapılır.
 */
async function callClaude(req: CanvasRequest): Promise<unknown[]> {
  const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 0 }); // ANTHROPIC_API_KEY ortam değişkeninden okunur
  const model = process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_CLAUDE_MODEL;
  const effort = (process.env.ANTHROPIC_EFFORT?.trim() || "low") as "low" | "medium" | "high" | "none";

  const params = {
    model,
    max_tokens: 16000,
    system: SYSTEM_PROMPT + CLAUDE_SUFFIX,
    tools: [CANVAS_TOOL],
    tool_choice: { type: "auto" as const },
    messages: [{ role: "user" as const, content: buildUserContent(req) }],
    ...(effort !== "none" ? { output_config: { effort } } : {}),
  };

  // Güvenlik sınıflandırıcısı bir isteği reddederse, destekleyen modellerde
  // API isteği aynı çağrı içinde uygun bir yedek modelle yeniden çalıştırır.
  const response = FALLBACK_CAPABLE.has(model)
    ? await client.beta.messages.create({
        ...params,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      })
    : await client.messages.create(params);

  if (response.stop_reason === "refusal") {
    return [{ op: "message", text: "Bu isteğe yardımcı olamıyorum. Farklı bir şekilde ifade etmeyi dener misin?" }];
  }

  const ops: unknown[] = [];
  let text = "";
  for (const block of response.content) {
    if (block.type === "tool_use" && block.name === TOOL_NAME) {
      const input = block.input as { operations?: unknown };
      if (Array.isArray(input?.operations)) ops.push(...input.operations);
    } else if (block.type === "text") {
      text += block.text;
    }
  }
  // Model aracı çağırmadan düz metin döndürdüyse bunu mesaj olarak göster.
  if (!ops.length && text.trim()) ops.push({ op: "message", text: text.trim().slice(0, 600) });
  if (response.stop_reason === "max_tokens") {
    ops.push({ op: "message", text: "Yanıt çok uzun olduğu için kesildi; isteği daraltmayı dene." });
  }
  return ops;
}

const isTimeout = (err: unknown) =>
  err instanceof Error && /abort|timeout|timed out/i.test(`${err.name} ${err.message}`);

/** Denenecek Gemini modelleri ve anahtarları (tekrarlar atılır). */
export function geminiOptions(): { models: string[]; keys: string[] } {
  const list = (v: string | undefined) => (v ?? "").split(",").flatMap((s) => s.trim() || []);
  const names = ["GEMINI_API_KEY", ...[2, 3, 4, 5].map((n) => `GEMINI_API_KEY_${n}`)];
  const main = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return {
    models: [...new Set([main, ...list(process.env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_GEMINI_FALLBACK)])],
    keys: [...new Set(names.flatMap((n) => list(process.env[n])))],
  };
}

/**
 * Kota (429) proje başınadır: aynı modeli sıradaki anahtarla dener.
 * Yoğunluk (5xx) ve takılma modele özgüdür: anahtarla uğraşmadan sıradaki
 * modele geçer. Hepsi doluysa süre bitene kadar baştan bir tur daha atar.
 */
export async function withFailover<T>(
  { models, keys }: { models: string[]; keys: string[] },
  call: (model: string, apiKey: string, timeoutMs: number) => Promise<T>,
  deadline = Date.now() + TIMEOUT_MS,
): Promise<T> {
  let lastError: unknown = new Error("Gemini anahtarı yok");
  for (let round = 0; round < 2; round++) {
    for (const model of models) {
      for (const key of keys) {
        const left = deadline - Date.now();
        if (left < 1000) throw lastError;
        try {
          return await call(model, key, Math.min(left, ATTEMPT_MS));
        } catch (err) {
          lastError = err;
          const status = err instanceof ApiError ? err.status : isTimeout(err) ? 504 : 0;
          if (status !== 429 && status < 500) throw err;
          console.warn(`[canvas] ${model}: ${status}, sıradaki seçenek deneniyor`);
          if (status >= 500) break;
        }
      }
    }
  }
  throw lastError;
}

/** Gemini'yi JSON modunda ve temperature 0 ile çağırır. */
async function callGemini(req: CanvasRequest): Promise<unknown[]> {
  const text = await withFailover(geminiOptions(), async (model, apiKey, timeout) => {
    const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout } });
    const response = await ai.models.generateContent({
      model,
      contents: buildUserContent(req),
      config: {
        systemInstruction: SYSTEM_PROMPT + GEMINI_SUFFIX,
        temperature: 0,
        responseMimeType: "application/json",
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    return response.text;
  });
  return parseJsonOperations(text);
}

/** Metni işlem dizisine çevirir; bozuk çıktıda BadOutputError fırlatır. */
export function parseJsonOperations(text: string | undefined): unknown[] {
  try {
    const parsed = JSON.parse(text ?? "") as { operations?: unknown } | unknown[];
    const ops = Array.isArray(parsed) ? parsed : parsed?.operations;
    if (Array.isArray(ops)) return ops;
  } catch {
    /* aşağıda tek tip hata */
  }
  throw new BadOutputError("Model çıktısı geçerli bir işlem listesi değil");
}

/** Etkin sağlayıcıyı çağırır ve ham işlem dizisini döndürür. */
export function callLLM(req: CanvasRequest): Promise<unknown[]> {
  return activeProvider() === "gemini" ? callGemini(req) : callClaude(req);
}

/** Hataları kullanıcıya gösterilecek kısa Türkçe mesaja çevirir. */
export function describeLlmError(err: unknown): string {
  if (err instanceof BadOutputError) return "Yapay zekâ anlaşılır bir kutu üretemedi. İsteğini biraz farklı yazıp tekrar dene.";
  if (err instanceof Anthropic.APIConnectionTimeoutError || isTimeout(err) || (err instanceof ApiError && err.status === 504)) {
    return "Yanıt çok uzun sürdü. Tekrar dene.";
  }
  if (err instanceof Anthropic.APIConnectionError) return "Yapay zekâ servisine bağlanılamadı.";
  if (err instanceof Anthropic.APIError || err instanceof ApiError) {
    const status = err.status ?? 500;
    if (status === 401 || status === 403) return "Sunucudaki API anahtarı geçersiz ya da yetkisiz.";
    if (status === 404) return "Sunucuda ayarlı model bulunamadı.";
    if (status === 429) return "Kullanım sınırına ulaşıldı; biraz bekleyip tekrar dene.";
    if (status === 400) return "İstek yapay zekâ servisi tarafından reddedildi.";
    return "Yapay zekâ servisi şu an yanıt veremiyor. Biraz sonra tekrar dene.";
  }
  return "Beklenmeyen bir hata oluştu. Tekrar dene.";
}
