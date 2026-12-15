import type { SubScores } from '../types/model';

interface RadarSeries {
  label: string;
  scores: SubScores;
  stroke: string;
  fill: string;
  dotColor: string;
  dashed?: boolean;
}

interface RadarChartProps {
  series: RadarSeries[];
  size?: number;
}

const AXES: Array<{ key: keyof SubScores; label: string }> = [
  { key: 'arena', label: '综合体感' },
  { key: 'aa_intelligence', label: 'AA 智力' },
  { key: 'reasoning', label: '逻辑推理' },
  { key: 'coding', label: '编程开发' },
  { key: 'chinese', label: '中文能力' },
  { key: 'multimodal', label: '多模态' },
];

export function RadarChart({ series, size = 260 }: RadarChartProps) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.29;
  const levels = [25, 50, 75, 100];

  const getPoint = (axisIdx: number, value: number) => {
    const angle = (Math.PI * 2 * axisIdx) / AXES.length - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, value)) / 100) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  return (
    <div className="flex flex-col items-center">
      <svg
        width={size}
        height={size}
        viewBox={`-44 -18 ${size + 88} ${size + 36}`}
        className="overflow-visible select-none"
      >
        {/* 同心网格多边形 */}
        {levels.map((lvl) => {
          const pts = AXES.map((_, idx) => {
            const p = getPoint(idx, lvl);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={lvl}
              points={pts}
              fill="none"
              className="stroke-slate-200 dark:stroke-slate-800"
              strokeWidth={1}
              strokeDasharray={lvl === 100 ? undefined : '3 3'}
            />
          );
        })}

        {/* 轴线与维度标签（左右轴采用 start/end 对齐彻底避免与六边形重叠） */}
        {AXES.map((axis, idx) => {
          const angle = (Math.PI * 2 * idx) / AXES.length - Math.PI / 2;
          const cosA = Math.cos(angle);
          const end = getPoint(idx, 100);
          const labelPos = getPoint(idx, Math.abs(cosA) > 0.2 ? 116 : 122);
          const anchor =
            cosA > 0.2 ? 'start' : cosA < -0.2 ? 'end' : 'middle';
          const dx = cosA > 0.2 ? 4 : cosA < -0.2 ? -4 : 0;
          return (
            <g key={axis.key}>
              <line
                x1={cx}
                y1={cy}
                x2={end.x}
                y2={end.y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth={1}
              />
              <text
                x={labelPos.x + dx}
                y={labelPos.y}
                textAnchor={anchor}
                dominantBaseline="middle"
                className="text-xs font-medium [fill:var(--ink-3)]"
              >
                {axis.label}
              </text>
            </g>
          );
        })}

        {/* 刻度数字 */}
        {[50, 100].map((lvl) => (
          <text
            key={lvl}
            x={cx + 4}
            y={cy - (lvl / 100) * radius + 3}
            className="text-xs font-mono tabular-nums [fill:var(--ink-4)]"
          >
            {lvl}
          </text>
        ))}

        {/* 数据多边形 */}
        {series.map((s) => {
          const pts = AXES.map((axis, idx) => {
            const val = s.scores[axis.key] ?? 0;
            const p = getPoint(idx, val);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');

          return (
            <g key={s.label}>
              <polygon
                points={pts}
                fill={s.fill}
                stroke={s.stroke}
                strokeWidth={s.dashed ? 1.5 : 2}
                strokeDasharray={s.dashed ? '5 4' : undefined}
                strokeLinejoin="round"
              />
              {AXES.map((axis, idx) => {
                const rawVal = s.scores[axis.key];
                const p = getPoint(idx, rawVal ?? 0);
                return (
                  <circle
                    key={`${s.label}-${axis.key}`}
                    cx={p.x}
                    cy={p.y}
                    r={rawVal === null ? 2.5 : 3.5}
                    fill={rawVal === null ? '#b4ab97' : s.dotColor}
                    className="[stroke:var(--surface-card)]"
                    strokeWidth={1.3}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>

      {series.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-xs">
          {series.map((s) => (
            <div
              key={s.label}
              className="flex items-center gap-1.5 text-ink-2"
            >
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: s.stroke }}
              />
              <span className="font-semibold">{s.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
