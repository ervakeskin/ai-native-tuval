import { describe, expect, it } from "vitest";
import { mockOperations } from "../mock";
import { applyOperations } from "../reducer";
import { parseOperations } from "../schema";
import type { Block, Operation } from "../types";

const note = (id: string, markdown = "x"): Block => ({ id, type: "note", title: id, data: { markdown } });

const checklist: Block = {
  id: "vize-listesi",
  type: "checklist",
  title: "Vize listesi",
  data: {
    items: [
      { id: "a", text: "Algoritmalar", done: true },
      { id: "b", text: "Fizik", done: false },
    ],
  },
};

describe("applyOperations", () => {
  it("add: kutuyu sona ekler ve değişen olarak işaretler", () => {
    const r = applyOperations([note("a")], [{ op: "add", block: note("b") }]);
    expect(r.blocks.map((b) => b.id)).toEqual(["a", "b"]);
    expect(r.changedIds).toEqual(["b"]);
  });

  it("add + afterId: kutuyu belirtilen kutunun hemen arkasına ekler", () => {
    const r = applyOperations([note("a"), note("c")], [{ op: "add", block: note("b"), afterId: "a" }]);
    expect(r.blocks.map((b) => b.id)).toEqual(["a", "b", "c"]);
  });

  it("add: aynı kimlik tekrar gelirse kopya oluşturmaz, yerinde değiştirir", () => {
    const r = applyOperations([note("a", "eski")], [{ op: "add", block: note("a", "yeni") }]);
    expect(r.blocks).toHaveLength(1);
    expect(r.blocks[0].data.markdown).toBe("yeni");
  });

  it("update: veriyi sığ birleştirir, diğer alanları korur", () => {
    const chart: Block = {
      id: "grafik",
      type: "chart",
      title: "Süre",
      data: { kind: "bar", unit: "saat", points: [{ label: "A", value: 1 }] },
    };
    const r = applyOperations([chart], [{ op: "update", id: "grafik", patch: { data: { kind: "pie" }, title: "Yeni" } }]);
    expect(r.blocks[0].title).toBe("Yeni");
    expect(r.blocks[0].data).toMatchObject({ kind: "pie", unit: "saat", points: [{ label: "A", value: 1 }] });
    expect(r.changedIds).toEqual(["grafik"]);
  });

  it("update: kullanıcının işaretlediği maddeler başlık güncellemesinde korunur", () => {
    const r = applyOperations([checklist], [{ op: "update", id: "vize-listesi", patch: { title: "Hazırlık" } }]);
    expect(r.blocks[0].data.items[0].done).toBe(true);
  });

  it("update: olmayan kutuyu güncellemeye çalışmak atlanır, çökmez", () => {
    const r = applyOperations([note("a")], [{ op: "update", id: "yok", patch: { title: "?" } }]);
    expect(r.blocks).toMatchObject([note("a")]);
    expect(r.skipped).toBe(1);
  });

  it("remove: kutuyu siler", () => {
    const r = applyOperations([note("a"), note("b")], [{ op: "remove", id: "a" }]);
    expect(r.blocks.map((b) => b.id)).toEqual(["b"]);
  });

  it("reorder: verilen sırayı uygular, listede olmayanları sona bırakır", () => {
    const r = applyOperations([note("a"), note("b"), note("c")], [{ op: "reorder", ids: ["c", "a", "zzz"] }]);
    expect(r.blocks.map((b) => b.id)).toEqual(["c", "a", "b"]);
  });

  it("message: yalnızca ilk mesajı döndürür", () => {
    const r = applyOperations([], [
      { op: "message", text: "bir" },
      { op: "message", text: "iki" },
    ]);
    expect(r.message).toBe("bir");
  });

  it("girdi dizisini değiştirmez (saf fonksiyon)", () => {
    const input = [note("a")];
    const snapshot = JSON.stringify(input);
    applyOperations(input, [{ op: "remove", id: "a" }, { op: "add", block: note("b") }]);
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});

describe("parseOperations", () => {
  it("geçersiz işlemleri atlar, geçerli olanları korur", () => {
    const { operations, skipped } = parseOperations([
      { op: "add", block: { id: "Not 1", type: "note", title: "Not", data: { markdown: "merhaba" } } },
      { op: "explode" },
      { op: "add", block: { id: "x", type: "iframe", title: "x", data: {} } },
      { op: "remove" },
      { op: "message", text: "tamam" },
      { op: "message", text: "ikinci mesaj" },
    ]);
    expect(operations).toHaveLength(2);
    expect(skipped).toBe(3); // fazladan mesaj hata sayılmaz
    // Kimlik kısa ve güvenli hale getirilir.
    expect((operations[0] as Extract<Operation, { op: "add" }>).block.id).toBe("not-1");
  });

  it("javascript: bağlantılarını reddeder", () => {
    const { operations } = parseOperations([
      {
        op: "add",
        block: { id: "l", type: "link-list", title: "L", data: { links: [{ title: "kötü", url: "javascript:alert(1)" }] } },
      },
    ]);
    expect(operations).toHaveLength(0);
  });

  it("dizi olmayan girdide boş liste döner", () => {
    expect(parseOperations("merhaba").operations).toEqual([]);
  });
});

describe("demo senaryosu (mock + reducer)", () => {
  it("README'deki dört adımlık akışı uçtan uca uygular", () => {
    const step = (blocks: Block[], msg: string) =>
      applyOperations(blocks, parseOperations(mockOperations(msg, blocks)).operations).blocks;

    let s = step([], "Bu hafta vizelerim var, çalışma planı yapmak istiyorum");
    expect(s.map((b) => b.type).sort()).toEqual(["calendar", "checklist"]);

    s = step(s, "Veri tabanı vizesi perşembe, onu da ekle");
    const cal = s.find((b) => b.type === "calendar")!;
    expect(cal.data.events.some((e: { day: string; title: string }) => e.day === "thu" && /veri tabanı vizesi/i.test(e.title))).toBe(true);

    s = step(s, "Hangi derse ne kadar çalıştığımı grafikte göster");
    expect(s.some((b) => b.type === "chart")).toBe(true);

    s = step(s, "Takvime gerek yok artık");
    expect(s.some((b) => b.type === "calendar")).toBe(false);
    expect(s).toHaveLength(2);
  });
});
