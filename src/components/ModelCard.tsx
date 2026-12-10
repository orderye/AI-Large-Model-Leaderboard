import { Check, Copy, Crosshair, Swords } from 'lucide-react';
import { useState } from 'react';
import { showToast } from '../utils/toast';
import { AnimatedNumber } from './AnimatedNumber';
import type { AudienceMode, LLMModel, TierColumnConfig } from '../types/model';
import {
  formatPriceCompact,
  getBlendedPrice,
  getRelativePercent,
  getTierGrade,
  type PositionedModel,
} from '../utils/ladderLayout';
import type { VramMatchResult } from '../utils/vramFilter';

interface ModelCardProps {
  positioned: PositionedModel;
  columnConfig: TierColumnConfig;
  mode: AudienceMode;
  cardHeight: number;
  anchorScore: number | null;
  isAnchor: boolean;
  isPkSelected: boolean;
  pkIndex: number;
  isHovered: boolean;
  index: number;
  vramMatch: VramMatchResult;
  onHover: (modelId: string | null) => void;
  onSelectDetail: (model: LLMModel) => void;
  onToggleAnchor: (model: LLMModel) => void;
  onTogglePk: (model: LLMModel) => void;
}

export function ModelCard({
  positioned,
  columnConfig,
  mode,
  cardHeight,
  anchorScore,
  isAnchor,
  isPkSelected,
  pkIndex,
  isHovered,
  index,
  vramMatch,
  onHover,
  onSelectDetail,
  onToggleAnchor,
  onTogglePk,
}: ModelCardProps) {
  const [copiedCmd, setCopiedCmd] = useState(false);
  const { model, score, actualY, displaced, globalRank } = positioned;
  const relPercent = getRelativePercent(score, anchorScore);
  const tier = getTierGrade(score);
  const blendedPrice = getBlendedPrice(model);

  const isVramDimmed = mode === 'dev' && vramMatch.status === 'incompatible';
  const isVramHighlighted =
    mode === 'dev' &&
    (vramMatch.status === 'direct' || vramMatch.status === 'distilled');

  const handleCopyOllama = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!vramMatch.ollamaCmd) return;
    try {
      await navigator.clipboard.writeText(vramMatch.ollamaCmd);
      setCopiedCmd(true);
      showToast('已复制本地运行命令');
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${model.name}（${model.provider}）${score.toFixed(1)} 分，查看详情`}
      style={{
        top: `${actualY}px`,
        height: `${cardHeight}px`,
        animationDelay: `${Math.min(index * 16, 220)}ms`,
      }}
      onMouseEnter={() => onHover(model.id)}
      onMouseLeave={() => onHover(null)}
      onClick={() => onSelectDetail(model)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectDetail(model);
        }
      }}
      className={`group animate-card-in absolute right-3 left-3 cursor-pointer overflow-hidden rounded-xl border py-2 pr-3.5 pl-4 transition-[top,transform,opacity,border-color,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        isVramDimmed
          ? 'border-line-2 bg-surface-3/50 opacity-25 grayscale hover:opacity-65'
          : isAnchor
            ? 'border-amber-400/90 bg-amber-50/80 shadow-md shadow-amber-500/10 ring-1 ring-amber-400/40 dark:border-amber-400/70 dark:bg-amber-500/[0.09] dark:shadow-amber-500/10'
            : isPkSelected
              ? 'border-indigo-500 bg-indigo-50/70 shadow-md shadow-indigo-500/10 ring-1 ring-indigo-500/35 dark:border-indigo-400/70 dark:bg-indigo-500/[0.12] dark:shadow-indigo-500/15'
              : isVramHighlighted
                ? 'border-emerald-400/80 bg-emerald-50/60 shadow-sm shadow-emerald-500/10 ring-1 ring-emerald-400/30 dark:border-emerald-400/50 dark:bg-emerald-500/[0.1]'
                : isHovered
                  ? `bg-surface-card shadow-[0_6px_20px_rgba(15,23,42,0.09)] ${columnConfig.borderClass} dark:bg-surface-4 dark:shadow-[0_8px_24px_rgba(0,0,0,0.5)]`
                  : 'border-line-1 bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:-translate-y-px hover:border-stone-300 dark:hover:border-white/[0.16]'
      }`}
    >
      {/* 左侧阵营细色条 */}
      <span
        className={`pointer-events-none absolute inset-y-2 left-1 w-[3px] rounded-full transition-all ${
          isAnchor
            ? 'bg-amber-400 opacity-100'
            : isPkSelected
              ? 'bg-indigo-500 opacity-100'
              : `${columnConfig.stripClass} ${isHovered ? 'opacity-100' : 'opacity-40 dark:opacity-45'}`
        }`}
      />

      {/* 左侧防重叠偏移提示圆点 */}
      <span
        className={`pointer-events-none absolute top-1/2 -left-[3px] h-1.5 w-1.5 -translate-y-1/2 rounded-full transition-transform ${
          isHovered
            ? 'scale-125 bg-indigo-500 dark:bg-indigo-400'
            : displaced
              ? 'bg-stone-400 dark:bg-slate-600'
              : 'bg-transparent'
        }`}
      />

      {/* 第一行：模型名 + 徽标 + 核心分 */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] font-bold tabular-nums text-ink-3">
              #{globalRank}
            </span>
            <h3 className="truncate text-[14px] font-bold tracking-[-0.015em] text-ink-1">
              {model.name}
            </h3>
            {model.scores.is_preliminary && (
              <span className="shrink-0 rounded bg-surface-3 px-1 py-px text-[9.5px] font-semibold text-ink-2 ring-1 ring-line-1">
                初评
              </span>
            )}
            {model.is_archived && (
              <span className="shrink-0 rounded bg-amber-50 px-1 py-px text-[9.5px] font-semibold text-amber-700 ring-1 ring-amber-300/70 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/30">
                归档
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-3">
            <span className="truncate font-medium">{model.provider}</span>
            <span className="shrink-0 text-stone-300 dark:text-slate-600">·</span>
            <span className="shrink-0 whitespace-nowrap font-mono tabular-nums">
              {model.release_date.slice(0, 7)}
            </span>
            {mode === 'dev' && model.dev_meta.params_total_b && (
              <>
                <span className="shrink-0 text-stone-300 dark:text-slate-600">·</span>
                <span className="shrink-0 whitespace-nowrap font-mono font-medium tabular-nums text-indigo-600 dark:text-indigo-300/90">
                  {model.dev_meta.params_active_b &&
                  model.dev_meta.params_active_b !== model.dev_meta.params_total_b
                    ? `${model.dev_meta.params_total_b}B/A${model.dev_meta.params_active_b}B`
                    : `${model.dev_meta.params_total_b}B`}
                </span>
              </>
            )}
          </div>
        </div>

        {/* 右上角核心分数 */}
        <div className="flex shrink-0 flex-col items-end">
          <div className="flex items-center gap-1.5">
            <span
              className={`rounded border px-1 py-px font-mono text-[9.5px] font-bold ${tier.colorClass}`}
            >
              {tier.grade}
            </span>
            <AnimatedNumber
              value={relPercent ?? score}
              suffix={relPercent !== null ? '%' : ''}
              className="font-mono text-[16px] font-extrabold leading-none tracking-tight text-ink-1"
            />
          </div>
          {relPercent !== null && (
            <span className="mt-0.5 font-mono text-[10px] tabular-nums text-ink-3">
              {score.toFixed(1)} 分
            </span>
          )}
        </div>
      </div>

      {/* 第二行：大众标签 vs 极客硬核指标 */}
      <div className="mt-1.5 flex items-center gap-1.5 overflow-hidden">
        {mode === 'consumer' ? (
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
            {model.badges.slice(0, 3).map((badge) => (
              <span
                key={badge}
                className="truncate rounded-md bg-surface-3 px-1.5 py-0.5 text-[10px] font-medium text-ink-2"
              >
                {badge}
              </span>
            ))}
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden font-mono text-[10px] tabular-nums">
            {isVramHighlighted && vramMatch.ollamaCmd ? (
              <button
                type="button"
                onClick={handleCopyOllama}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 font-sans text-[10px] font-semibold text-emerald-800 transition hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/35"
                title={`点击复制: ${vramMatch.ollamaCmd}`}
              >
                {copiedCmd ? (
                  <>
                    <Check className="h-3 w-3" />
                    <span>已复制 Ollama</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span className="truncate">{vramMatch.matchedLabel}</span>
                  </>
                )}
              </button>
            ) : (
              <>
                <span className="rounded bg-surface-3 px-1.5 py-0.5 text-ink-2">
                  {model.dev_meta.context_window_k >= 1000
                    ? `${(model.dev_meta.context_window_k / 1000).toFixed(0)}M`
                    : `${model.dev_meta.context_window_k}K`}
                </span>
                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800 dark:bg-amber-500/12 dark:text-amber-300">
                  {formatPriceCompact(blendedPrice)}
                </span>
                <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-700 dark:bg-sky-500/12 dark:text-sky-300">
                  {model.dev_meta.speed_tps}t/s
                </span>
                {model.local_deploy.can_run_local &&
                  model.local_deploy.min_vram_gb_q4 !== null && (
                    <span className="hidden rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700 xl:inline dark:bg-emerald-500/12 dark:text-emerald-300">
                      {model.local_deploy.min_vram_gb_q4}G
                    </span>
                  )}
                {(model.hub_resources?.huggingface ||
                  model.hub_resources?.modelscope) && (
                  <span className="hidden rounded bg-violet-50 px-1.5 py-0.5 font-sans text-[9.5px] font-semibold text-violet-700 2xl:inline dark:bg-violet-500/15 dark:text-violet-300">
                    HF·魔搭
                  </span>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* 悬浮玻璃快捷操作浮层（彻底避免与底部标签碰撞挤压） */}
      <div
        className={`absolute right-2.5 bottom-2 flex items-center gap-1 rounded-lg border border-line-1 bg-surface-card/95 p-0.5 shadow-sm backdrop-blur-md transition-all ${
          isHovered || isAnchor || isPkSelected
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-1 opacity-0 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleAnchor(model);
          }}
          title={isAnchor ? '取消 100% 基准线' : '设为 100% 锚点基准线'}
          aria-label={isAnchor ? '取消 100% 基准线' : '设为 100% 锚点基准线'}
          className={`pressable rounded-md p-1 ${
            isAnchor
              ? 'bg-amber-500 text-white dark:bg-amber-400 dark:text-slate-950'
              : 'text-ink-3 hover:bg-amber-100 hover:text-amber-700 dark:hover:bg-white/10 dark:hover:text-amber-300'
          }`}
        >
          <Crosshair className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePk(model);
          }}
          title={isPkSelected ? '移出双模型 PK' : '加入双模型 PK'}
          aria-label={isPkSelected ? '移出双模型 PK' : '加入双模型 PK'}
          className={`pressable inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
            isPkSelected
              ? pkIndex === 0
                ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                : 'bg-amber-500 text-white dark:bg-amber-400 dark:text-slate-950'
              : 'text-ink-2 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-white/10 dark:hover:text-indigo-300'
          }`}
        >
          <Swords className="h-2.5 w-2.5" />
          <span>{isPkSelected ? (pkIndex === 0 ? 'A' : 'B') : 'PK'}</span>
        </button>
      </div>
    </div>
  );
}
