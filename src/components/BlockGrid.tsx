"use client";
import { useMemo } from "react";
import ReactGridLayout, { useContainerWidth } from "react-grid-layout";
import { getCompactor, type LayoutItem } from "react-grid-layout/core";
import { COLS, GAP, MIN_H, MIN_W, ROW_HEIGHT } from "@/lib/layout";
import type { Block, Layout } from "@/lib/types";

const MOBILE = 720;
// Sürüklerken altındaki kutulara dokunma; çakışmayı bırakınca reducer çözer.
// (Varsayılan davranış, üzerinden geçilen kutuları kalıcı olarak iter.)
const overlapWhileDragging = getCompactor(null, true);

type Props = {
  blocks: Block[];
  onPlace: (id: string, layout: Layout) => void;
  renderBlock: (block: Block) => React.ReactNode;
};

/**
 * Serbest yerleşimli ızgara: kutu bırakıldığı yere sabitlenir, boşluklar
 * kendiliğinden kapanmaz. Dar ekranda kutular tek sütunda sıralanır ve
 * kayıtlı masaüstü konumları değişmez.
 */
export function BlockGrid({ blocks, onPlace, renderBlock }: Props) {
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const mobile = width < MOBILE;

  const layout = useMemo(() => {
    if (!mobile) return blocks.map((b) => ({ i: b.id, ...b.layout!, minW: MIN_W, minH: MIN_H }));
    const sorted = [...blocks].sort((a, b) => a.layout!.y - b.layout!.y || a.layout!.x - b.layout!.x);
    const ends = sorted.reduce<number[]>((acc, b) => [...acc, (acc.at(-1) ?? 0) + b.layout!.h], []);
    return sorted.map((b, i) => ({ i: b.id, x: 0, y: ends[i] - b.layout!.h, w: 1, h: b.layout!.h }));
  }, [blocks, mobile]);

  const save = (_: unknown, before: LayoutItem | null, after: LayoutItem | null) => {
    if (!before || !after) return;
    const { i, x, y, w, h } = after;
    if (x !== before.x || y !== before.y || w !== before.w || h !== before.h) onPlace(i, { x, y, w, h });
  };

  return (
    <div ref={containerRef}>
      {mounted && (
        <ReactGridLayout
          width={width}
          layout={layout}
          gridConfig={{ cols: mobile ? 1 : COLS, rowHeight: ROW_HEIGHT, margin: [GAP, GAP], containerPadding: [0, 0] }}
          dragConfig={{ enabled: !mobile, handle: ".drag-handle", cancel: "button,input,a" }}
          resizeConfig={{ enabled: !mobile, handles: ["se"] }}
          compactor={overlapWhileDragging}
          onDragStop={save}
          onResizeStop={save}
        >
          {blocks.map((b) => (
            <div key={b.id} data-block={b.id}>
              {renderBlock(b)}
            </div>
          ))}
        </ReactGridLayout>
      )}
    </div>
  );
}
