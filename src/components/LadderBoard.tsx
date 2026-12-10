import type { RefObject } from 'react';
import { useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';
import type { AudienceMode, DimensionKey, LLMModel } from '../types/model';
import { DIMENSIONS, TIER_COLUMNS } from '../types/model';
import type { LadderLayoutResult, PositionedModel } from '../utils/ladderLayout';
import { TIER_BANDS } from '../utils/ladderLayout';
import { matchModelVram } from '../utils/vramFilter';
import { ModelCard } from './ModelCard';

interface LadderBoardProps {
  exportRef: RefObject<HTMLDivElement | null>;
  theme: ThemeMode;
  layout: LadderLayoutResult;
  mode: AudienceMode;
  dimension: DimensionKey;
  updatedDate: string;
  anchorModel: LLMModel | null;
  anchorScore: number | null;
  pkModels: LLMModel[];
  selectedVramGb: number | null;
  onSelectDetail: (model: LLMModel) => void;
  onToggleAnchor: (model: LLMModel) => void;
  onTogglePk: (model: LLMModel) => void;
}

export function LadderBoard({
  exportRef,
  theme,
  layout,
  mode,
  dimension,
  updatedDate,
  anchorModel,
  anchorScore,
  pkModels,
  selectedVramGb,
  onSelectDetail,
  onToggleAnchor,
  onTogglePk,
}: LadderBoardProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const dimConfig = DIMENSIONS.find((d) => d.key === dimension);

  const ticks = useMemo(() => {
    const arr: number[] = [];
    for (let s = layout.maxScoreTick; s >= layout.minScoreTick; s -= 5) {
      arr.push(s);
    }
    return arr;
  }, [layout.maxScoreTick, layout.minScoreTick]);

  const hoveredPositioned: PositionedModel | null = useMemo(() => {
    if (!hoveredId) return null;
    for (const col of TIER_COLUMNS) {
      const found = layout.columns[col.key].find((p) => p.model.id === hoveredId);
      if (found) return found;
    }
    return null;
  }, [hoveredId, layout.columns]);

  const anchorY = useMemo(() => {
    if (anchorScore === null) return null;
    return Math.round(
      layout.topPadding + (layout.maxScoreTick - anchorScore) * layout.pxPerPoint
    );
  }, [anchorScore, layout.maxScoreTick, layout.pxPerPoint, layout.topPadding]);

  const hoveredColumn = useMemo(() => {
    if (!hoveredId) return null;
    for (const col of TIER_COLUMNS) {
      if (layout.columns[col.key].some((p) => p.model.id === hoveredId)) {
        return col.key;
      }
    }
    return null;
  }, [hoveredId, layout.columns]);

  const totalDisplayed = TIER_COLUMNS.reduce(
    (sum, col) => sum + layout.columns[col.key].length,
    0
  );

  const isDark = theme === 'dark';

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-4 pb-28 sm:px-6">
      <div className="relative">
        {/* 移动端横向滚动提示：右缘渐隐，滑动后不再压住卡片 */}
        <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-8 rounded-r-2xl bg-gradient-to-l from-surface-1/95 to-transparent lg:hidden" />
        <div className="animate-fade-in overflow-x-auto rounded-2xl border border-line-1 bg-surface-1 shadow-[0_6px_24px_rgba(15,23,42,0.05)] transition-colors dark:shadow-[0_14px_44px_rgba(0,0,0,0.5)]">
        {/* 可导出的完整一图流容器 */}
        <div
          ref={exportRef}
          className="min-w-[1180px] bg-surface-1 text-ink-1"
        >
          {/* 海报顶部信息带 */}
          <div className="flex items-center justify-between border-b border-line-1 bg-gradient-to-r from-surface-2 via-indigo-50/45 to-surface-2 px-6 py-3.5 dark:via-indigo-500/[0.05]">
            <div className="flex items-center gap-3">
              <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-bold text-accent ring-1 ring-indigo-500/20 dark:ring-indigo-400/25">
                LLM LADDER 2026
              </span>
              <span className="text-[15px] font-extrabold tracking-tight text-ink-1">
                {dimConfig?.label}天梯图
              </span>
              <span className="text-xs text-ink-3">
                · {mode === 'consumer' ? '大众选型视角' : '极客工程视角'}
                {selectedVramGb !== null && mode === 'dev'
                  ? ` · 显存高亮 ≤ ${selectedVramGb}G`
                  : ''}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-ink-3">
              {anchorModel && (
                <span className="text-amber-700 dark:text-amber-300">
                  100% 基准: <strong>{anchorModel.name}</strong>
                </span>
              )}
              <span className="font-mono tabular-nums">
                {totalDisplayed} 款在榜 · {updatedDate}
              </span>
            </div>
          </div>

          {/* 列头：左侧刻度尺头 + 4 大阵营列头 */}
          <div className="grid grid-cols-[92px_repeat(4,minmax(0,1fr))] border-b border-line-1 bg-surface-2">
            <div className="flex flex-col items-center justify-center gap-0.5 border-r border-line-1 py-3">
              <span className="font-mono text-[10px] font-bold tracking-[0.12em] text-ink-3">
                SCORE
              </span>
              <span className="font-mono text-[10px] tabular-nums text-ink-3/80">
                0–100
              </span>
            </div>

            {TIER_COLUMNS.map((col, idx) => (
              <div
                key={col.key}
                className={`relative px-4 py-3 ${
                  idx < TIER_COLUMNS.length - 1 ? 'border-r border-line-2' : ''
                }`}
              >
                <div
                  className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r ${col.glowClass}`}
                />
                <div className="flex items-center justify-between gap-2">
                  <h2 className={`text-[13.5px] font-extrabold tracking-tight ${col.accentClass}`}>
                    {col.label}
                  </h2>
                  <span
                    className={`rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${col.badgeClass}`}
                  >
                    {layout.columns[col.key].length}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-ink-3">
                  {col.subtitle}
                </p>
              </div>
            ))}
          </div>

          {/* 主天梯画布：左刻度尺 + 水平梯队色带 + 4列模型卡片 */}
          <div
            className="ladder-grid-bg relative grid grid-cols-[92px_repeat(4,minmax(0,1fr))]"
            style={{ height: `${layout.canvasHeight}px` }}
          >
            {/* 横跨四列的梯队微色带 + 背景分数基准线 */}
            <div className="pointer-events-none absolute inset-0 left-[92px]">
              {/* 柔和梯队水平色带 */}
              {TIER_BANDS.map((band) => {
                const topScore = Math.min(band.from, layout.maxScoreTick);
                const bottomScore = Math.max(band.to, layout.minScoreTick);
                if (topScore <= bottomScore) return null;
                const topY = Math.round(
                  layout.topPadding +
                    (layout.maxScoreTick - topScore) * layout.pxPerPoint
                );
                const heightPx = Math.round(
                  (topScore - bottomScore) * layout.pxPerPoint
                );
                return (
                  <div
                    key={band.label}
                    style={{ top: `${topY}px`, height: `${heightPx}px` }}
                    className={`absolute inset-x-0 ${band.bgClass}`}
                  />
                );
              })}

              {/* 分数刻度线 */}
              {ticks.map((scoreTick) => {
                const y = Math.round(
                  layout.topPadding +
                    (layout.maxScoreTick - scoreTick) * layout.pxPerPoint
                );
                const isMajor = scoreTick % 10 === 0;
                return (
                  <div
                    key={scoreTick}
                    style={{ top: `${y}px` }}
                    className={`absolute inset-x-0 border-t ${
                      isMajor
                        ? 'border-dashed border-stone-300/60 dark:border-white/[0.065]'
                        : 'border-stone-200/45 dark:border-white/[0.028]'
                    }`}
                  />
                );
              })}

              {/* 100% 锚点基准横线 */}
              {anchorModel && anchorY !== null && (
                <div
                  style={{ top: `${anchorY}px` }}
                  className="animate-fade-in absolute inset-x-0 z-20 border-t-2 border-dashed border-amber-500/90 dark:border-amber-400/80"
                >
                  <span className="absolute -top-5 right-3 rounded-md bg-amber-500 px-2 py-0.5 font-mono text-[10px] font-bold text-white shadow dark:bg-amber-400 dark:text-slate-950">
                    ⚓ 100% 基准线 · {anchorModel.name} ({anchorScore?.toFixed(1)})
                  </span>
                </div>
              )}

              {/* 悬停精确原始分数激光线 */}
              {hoveredPositioned && (
                <div
                  style={{ top: `${hoveredPositioned.idealY}px` }}
                  className="absolute inset-x-0 z-20 border-t border-indigo-500/75 transition-[top] duration-150 dark:border-indigo-400/70 motion-reduce:transition-none"
                />
              )}
            </div>

            {/* 左侧精密纵轴刻度尺 */}
            <div className="relative border-r border-line-1 bg-surface-3/95 select-none">
              {ticks.map((scoreTick) => {
                const y = Math.round(
                  layout.topPadding +
                    (layout.maxScoreTick - scoreTick) * layout.pxPerPoint
                );
                const isMajor = scoreTick % 10 === 0;
                return (
                  <div
                    key={scoreTick}
                    style={{ top: `${y}px` }}
                    className="absolute inset-x-0 -translate-y-1/2 flex items-center justify-end pr-2.5"
                  >
                    {isMajor ? (
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-ink-3">
                        {scoreTick}
                      </span>
                    ) : (
                      <span className="h-px w-2 bg-stone-300/70 dark:bg-white/10" />
                    )}
                  </div>
                );
              })}

              {/* 梯队分区文字标识 */}
              {TIER_BANDS.map((band) => {
                const midScore = (band.from + band.to) / 2;
                if (
                  midScore > layout.maxScoreTick ||
                  midScore < layout.minScoreTick + 2
                ) {
                  return null;
                }
                const y = Math.round(
                  layout.topPadding +
                    (layout.maxScoreTick - midScore) * layout.pxPerPoint
                );
                return (
                  <span
                    key={band.label}
                    style={{ top: `${y}px` }}
                    className={`absolute left-1.5 -translate-y-1/2 text-[9.5px] font-bold tracking-tight ${band.textClass}`}
                  >
                    {band.label}
                  </span>
                );
              })}

              {/* 悬停时在标尺上高亮该模型真实原始分 */}
              {hoveredPositioned && (
                <div
                  style={{ top: `${hoveredPositioned.idealY}px` }}
                  className="absolute right-0.5 z-30 -translate-y-1/2 rounded-md bg-indigo-600 px-1.5 py-0.5 font-mono text-[10px] font-extrabold tabular-nums text-white shadow-md transition-[top] duration-150 dark:bg-indigo-400 dark:text-slate-950 motion-reduce:transition-none"
                >
                  {hoveredPositioned.score.toFixed(1)}
                </div>
              )}
            </div>

            {/* 四列模型天梯区 */}
            {TIER_COLUMNS.map((col, idx) => {
              const items = layout.columns[col.key];
              return (
                <div
                  key={col.key}
                  className={`relative transition-colors duration-300 ${
                    idx < TIER_COLUMNS.length - 1 ? 'border-r border-line-2' : ''
                  } ${hoveredColumn === col.key ? 'bg-surface-4/35' : ''}`}
                >
                  {/* 左侧防重叠引导虚线 */}
                  <svg
                    className="pointer-events-none absolute inset-y-0 left-0 z-10 h-full w-4 overflow-visible"
                    aria-hidden="true"
                  >
                    {items.map((p) => {
                      const isHov = hoveredId === p.model.id;
                      if (!p.displaced && !isHov) return null;
                      const cardMidY = p.actualY + layout.cardHeight / 2;
                      return (
                        <g key={`guide-${p.model.id}`}>
                          <line
                            x1={2}
                            y1={p.idealY}
                            x2={10}
                            y2={cardMidY}
                            stroke={
                              isHov
                                ? isDark
                                  ? 'rgba(129, 140, 248, 0.95)'
                                  : 'rgba(79, 70, 229, 0.9)'
                                : isDark
                                  ? 'rgba(148, 163, 184, 0.25)'
                                  : 'rgba(148, 163, 184, 0.45)'
                            }
                            strokeWidth={isHov ? 1.6 : 1}
                            strokeDasharray="2 2"
                          />
                          <circle
                            cx={2}
                            cy={p.idealY}
                            r={isHov ? 3 : 1.8}
                            fill={
                              isHov
                                ? isDark
                                  ? '#818cf8'
                                  : '#4f46e5'
                                : isDark
                                  ? '#475569'
                                  : '#94a3b8'
                            }
                          />
                        </g>
                      );
                    })}
                  </svg>

                  {/* 渲染列内模型卡片 */}
                  {items.map((positioned) => {
                    const pkIdx = pkModels.findIndex(
                      (m) => m.id === positioned.model.id
                    );
                    const vramMatch = matchModelVram(
                      positioned.model,
                      selectedVramGb
                    );
                    return (
                      <ModelCard
                        key={positioned.model.id}
                        positioned={positioned}
                        index={idx * 3 + items.indexOf(positioned)}
                        columnConfig={col}
                        mode={mode}
                        cardHeight={layout.cardHeight}
                        anchorScore={anchorScore}
                        isAnchor={anchorModel?.id === positioned.model.id}
                        isPkSelected={pkIdx !== -1}
                        pkIndex={pkIdx}
                        isHovered={hoveredId === positioned.model.id}
                        vramMatch={vramMatch}
                        onHover={setHoveredId}
                        onSelectDetail={onSelectDetail}
                        onToggleAnchor={onToggleAnchor}
                        onTogglePk={onTogglePk}
                      />
                    );
                  })}

                  {items.length === 0 && (
                    <div className="flex h-48 items-center justify-center px-4 text-center text-xs text-ink-3">
                      当前筛选条件下该阵营暂无模型
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 底部说明 & 长图水印栏 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-1 bg-surface-2 px-6 py-2.5 text-[11px] text-ink-3">
            <div className="flex flex-wrap items-center gap-2">
              <Info className="h-3.5 w-3.5 text-accent" />
              <span>
                点击卡片查看六维雷达与 HF/魔搭下载命令 · 悬停卡片查看左侧精确分数 · 支持设为 100% 基准线
              </span>
              {layout.excludedCount > 0 && (
                <span className="rounded bg-surface-4 px-1.5 py-0.5 text-[10px] text-ink-2">
                  已隐藏 {layout.excludedCount} 款缺少「{dimConfig?.shortLabel}」数据的模型
                </span>
              )}
            </div>
            <div className="font-mono text-[10px] tabular-nums text-ink-3">
              AI 大模型天梯榜 (LLM Ladder 2026) · {updatedDate}
            </div>
          </div>
        </div>
        </div>
      </div>
    </main>
  );
}
