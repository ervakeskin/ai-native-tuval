"use client";
import type { ComponentType } from "react";
import type { BlockType } from "@/lib/types";
import { CalendarBlock } from "./CalendarBlock";
import { ChartBlock } from "./ChartBlock";
import { ChecklistBlock } from "./ChecklistBlock";
import { ClockBlock } from "./ClockBlock";
import { CodeBlock } from "./CodeBlock";
import { CountdownBlock } from "./CountdownBlock";
import { KpiBlock } from "./KpiBlock";
import { LinkListBlock } from "./LinkListBlock";
import { NoteBlock } from "./NoteBlock";
import { TableBlock } from "./TableBlock";
import { TimerBlock } from "./TimerBlock";
import { WeatherBlock } from "./WeatherBlock";
import type { BlockViewProps } from "./types";

/** Kutu tipi -> önceden yazılmış React bileşeni. LLM yalnızca veriyi doldurur. */
export const BLOCK_VIEWS: { [K in BlockType]: ComponentType<BlockViewProps<K>> } = {
  note: NoteBlock,
  checklist: ChecklistBlock,
  table: TableBlock,
  chart: ChartBlock,
  calendar: CalendarBlock,
  timer: TimerBlock,
  code: CodeBlock,
  kpi: KpiBlock,
  "link-list": LinkListBlock,
  countdown: CountdownBlock,
  weather: WeatherBlock,
  clock: ClockBlock,
};
