export const BLOCK_TYPES = [
  "note",
  "checklist",
  "table",
  "chart",
  "calendar",
  "timer",
  "code",
  "kpi",
  "link-list",
  "countdown",
  "weather",
  "clock",
] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];
export type BlockSize = "sm" | "md" | "lg";

/** Tuvaldeki sabit konum: 12 sütunlu ızgarada sütun/satır birimleri. */
export type Layout = { x: number; y: number; w: number; h: number };

export type Block = {
  id: string;
  type: BlockType;
  title: string;
  // Her tipin kendi veri şekli vardır (bkz. schema.ts). Reducer bu alanı
  // tipine göre doğrular; bileşenler doğrulanmış veriyi alır.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  /** Yalnızca eklerken kullanılan genişlik ipucu. */
  size?: BlockSize;
  /** Kutunun tuvale sabitlendiği yer ve boyut. */
  layout?: Layout;
};

export type BlockPatch = Partial<Pick<Block, "title" | "data" | "size">> & { layout?: Partial<Layout> };

export type Operation =
  | { op: "add"; block: Block; afterId?: string }
  | { op: "update"; id: string; patch: BlockPatch }
  | { op: "remove"; id: string }
  | { op: "reorder"; ids: string[] }
  | { op: "message"; text: string };

export type ChatTurn = { role: "user" | "assistant"; text: string };

export type CanvasRequest = {
  message: string;
  blocks: Block[];
  history: ChatTurn[];
  focusId?: string;
  /** Kullanıcının yerel saati (YYYY-MM-DDTHH:MM); "yarın" gibi ifadeler için. */
  now?: string;
};

export type CanvasResponse = {
  operations: Operation[];
  demo: boolean;
  skipped?: number;
  error?: string;
};
