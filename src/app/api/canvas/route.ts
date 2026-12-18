import { connection } from "next/server";
import { mockOperations } from "@/lib/mock";
import { canvasRequestSchema, parseOperations } from "@/lib/schema";
import { BadOutputError, callLLM, describeLlmError, isDemoMode } from "@/lib/server/llm";
import { allowRequest } from "@/lib/server/rate-limit";
import type { CanvasRequest, CanvasResponse } from "@/lib/types";

export const maxDuration = 60;

const MAX_BODY = 300_000;

const fail = (error: string, status: number) =>
  Response.json({ operations: [], demo: isDemoMode(), error } satisfies CanvasResponse, { status });

/** İstemci, demo rozetini göstermek için modu buradan öğrenir. */
export async function GET() {
  await connection(); // env değişkeni build anında değil, istek anında okunsun
  return Response.json({ demo: isDemoMode() });
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (!allowRequest(ip)) return fail("Çok hızlı istek gönderdin. Bir dakika bekleyip tekrar dene.", 429);

  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return fail("Tuval çok büyüdü. Birkaç kutuyu silip tekrar dene.", 413);
    body = JSON.parse(text);
  } catch {
    return fail("İstek okunamadı.", 400);
  }

  const parsed = canvasRequestSchema.safeParse(body);
  if (!parsed.success) return fail("İstek doğrulanamadı. Mesajını kısaltıp tekrar dene.", 400);
  const req = parsed.data as CanvasRequest;

  try {
    const demo = isDemoMode();
    if (demo) await new Promise((r) => setTimeout(r, 500)); // gerçek bir çağrı hissi
    const raw = demo
      ? mockOperations(req.message, req.blocks, req.focusId, req.now ? new Date(req.now) : undefined)
      : await callLLM(req);

    const { operations, skipped } = parseOperations(raw);
    if (skipped) console.warn(`[canvas] ${skipped} geçersiz işlem atlandı`);
    // Modelin tüm değişiklikleri şemaya uymadıysa "ekledim" mesajını gösterme.
    if (skipped && !operations.some((o) => o.op !== "message")) throw new BadOutputError("Geçerli işlem yok");
    return Response.json({ operations, skipped, demo } satisfies CanvasResponse);
  } catch (err) {
    console.error("[canvas] istek başarısız:", err);
    return fail(describeLlmError(err), 502);
  }
}
