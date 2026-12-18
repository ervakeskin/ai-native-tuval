import type { BlockData } from "@/lib/schema";
import type { BlockType } from "@/lib/types";

export type BlockViewProps<T extends BlockType> = {
  data: BlockData[T];
  /** Kullanıcının elle yaptığı değişiklikleri duruma yazar. */
  onDataChange: (data: BlockData[T]) => void;
};
