import { formatCurrency } from "@/lib/format";
import type { TrendPoint } from "@/types/charts";

type TrendChartProps = {
  data: TrendPoint[];
  label: string;
  width?: number;
  height?: number;
};

/** Simple SVG line/area chart shared by the dashboard and reports pages. */
export default function TrendChart({
  data,
  label,
  width = 800,
  height = 240,
}: TrendChartProps) {
  const top = 20;
  const bottom = 35;
  const side = 15;
  const maximum = Math.max(1, ...data.map((item) => item.amount)) * 1.15;
  const plotHeight = height - top - bottom;
  const step = (width - side * 2) / Math.max(1, data.length - 1);

  const points = data.map((item, index) => ({
    ...item,
    x: side + index * step,
    y: top + (1 - item.amount / maximum) * plotHeight,
  }));

  const line = points.map(({ x, y }) => `${x},${y}`).join(" ");
  const area = `${side},${height - bottom} ${line} ${points.at(-1)?.x ?? width - side},${height - bottom}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full"
      role="img"
      aria-label={label}
    >
      {[0, 1, 2, 3, 4].map((index) => (
        <line
          key={index}
          x1={side}
          x2={width - side}
          y1={top + (index * plotHeight) / 4}
          y2={top + (index * plotHeight) / 4}
          stroke="#E9EEE8"
          strokeWidth="1"
        />
      ))}

      <polygon points={area} fill="#E7F3E9" opacity="0.8" />

      <polyline
        points={line}
        fill="none"
        stroke="#287B4B"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {points.map((point, index) => (
        <g key={`${point.day}-${index}`}>
          <circle cx={point.x} cy={point.y} r="4.5" fill="#287B4B" stroke="white" strokeWidth="2">
            <title>{`${point.day}: ${formatCurrency(point.amount)}`}</title>
          </circle>
          <text x={point.x} y={height - 10} textAnchor="middle" fontSize="12" fill="#78857B">
            {point.day}
          </text>
        </g>
      ))}
    </svg>
  );
}
