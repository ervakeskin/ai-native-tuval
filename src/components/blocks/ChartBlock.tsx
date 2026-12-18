"use client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BlockViewProps } from "./types";

const PALETTE = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--c6)"];

const axis = { stroke: "var(--faint)", tick: { fill: "var(--muted)", fontSize: 11 }, tickLine: false, axisLine: false };

function ChartTooltip({ active, payload, unit }: { active?: boolean; payload?: { payload: { label: string; value: number } }[]; unit?: string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-md border border-line bg-surface px-2 py-1 text-xs shadow-sm">
      <span className="text-muted">{p.label}: </span>
      <span className="font-medium tabular-nums">
        {p.value.toLocaleString("tr-TR")} {unit}
      </span>
    </div>
  );
}

export function ChartBlock({ data }: BlockViewProps<"chart">) {
  if (!data.points.length) return <p className="text-sm text-muted">Grafik için veri yok.</p>;
  const tooltip = <Tooltip cursor={{ fill: "var(--paper)" }} content={<ChartTooltip unit={data.unit} />} />;

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-32 w-full flex-1">
        <ResponsiveContainer width="100%" height="100%">
          {data.kind === "pie" ? (
            <PieChart>
              <Pie
                data={data.points}
                dataKey="value"
                nameKey="label"
                innerRadius="55%"
                outerRadius="85%"
                paddingAngle={2}
                stroke="var(--surface)"
                strokeWidth={2}
                isAnimationActive
              >
                {data.points.map((_, i) => (
                  <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                ))}
              </Pie>
              {tooltip}
            </PieChart>
          ) : data.kind === "line" ? (
            <LineChart data={data.points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="label" {...axis} />
              <YAxis {...axis} />
              {tooltip}
              <Line type="monotone" dataKey="value" stroke="var(--c1)" strokeWidth={2} dot={{ r: 3, fill: "var(--c1)" }} />
            </LineChart>
          ) : (
            <BarChart data={data.points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="label" {...axis} interval={0} />
              <YAxis {...axis} />
              {tooltip}
              <Bar dataKey="value" fill="var(--c1)" radius={[4, 4, 0, 0]} maxBarSize={40} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      {data.kind === "pie" && (
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          {data.points.map((p, i) => (
            <li key={i} className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
              {p.label}
              <span className="tabular-nums text-ink">{p.value.toLocaleString("tr-TR")}</span>
            </li>
          ))}
        </ul>
      )}
      {data.unit && data.kind !== "pie" && <p className="mt-1 text-right text-[0.7rem] text-faint">Birim: {data.unit}</p>}
    </div>
  );
}
