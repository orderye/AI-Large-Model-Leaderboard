import type { AudienceMode, DimensionKey, LLMModel, TierColumn } from '../types/model';
import { TIER_COLUMNS } from '../types/model';

export interface PositionedModel {
  model: LLMModel;
  score: number;
  idealY: number;
  actualY: number;
  displaced: boolean;
  rankInColumn: number;
  globalRank: number;
}

export interface LadderLayoutResult {
  columns: Record<TierColumn, PositionedModel[]>;
  canvasHeight: number;
  topPadding: number;
  pxPerPoint: number;
  minScoreTick: number;
  maxScoreTick: number;
  cardHeight: number;
  excludedCount: number;
}

export function getActiveScore(
  model: LLMModel,
  dimension: DimensionKey,
  mode: AudienceMode
): number | null {
  switch (dimension) {
    case 'overall':
      return mode === 'consumer'
        ? model.scores.public_overall
        : model.scores.dev_overall;
    case 'aa_intelligence':
      return model.scores.sub_scores.aa_intelligence;
    case 'coding':
      return model.scores.sub_scores.coding;
    case 'reasoning':
      return model.scores.sub_scores.reasoning;
    case 'chinese':
      return model.scores.sub_scores.chinese;
    case 'multimodal':
      return model.scores.sub_scores.multimodal;
    case 'office':
      return model.scores.sub_scores.office;
    case 'value':
      return model.scores.value_score;
  }
}

export function getRelativePercent(
  score: number,
  anchorScore: number | null
): number | null {
  if (!anchorScore || anchorScore <= 0) return null;
  return Math.round((score / anchorScore) * 1000) / 10;
}

export function getBlendedPrice(model: LLMModel): number {
  if (typeof model.dev_meta.blended_price_usd_per_1m === 'number') {
    return model.dev_meta.blended_price_usd_per_1m;
  }
  const { input, output } = model.dev_meta.api_pricing_usd_per_1m;
  return Math.round((0.75 * input + 0.25 * output) * 1000) / 1000;
}

export function formatPriceCompact(usdPer1M: number): string {
  if (usdPer1M <= 0) return '免费/自部署';
  if (usdPer1M < 0.1) return `$${usdPer1M.toFixed(3)}/M`;
  if (usdPer1M < 1) return `$${usdPer1M.toFixed(2)}/M`;
  return `$${usdPer1M.toFixed(1)}/M`;
}

/**
 * 分级阈值（与 v2.5 分位基线联动）：
 *   S+ ≥ 80 ≈ 前 7%（P93）、S ≥ 72 ≈ 前 22%（P78）、A+ ≥ 62 ≈ 中位数以上、
 *   A ≥ 50 ≈ 前 75%（P25）、B ≥ 38 ≈ 前 95%（P5）、其余为 C。
 * 单一维度与综合榜共用同一套阈值，同一个徽标在任何维度代表同样的稀缺度。
 */
export const GRADE_THRESHOLDS = {
  sPlus: 80,
  s: 72,
  aPlus: 62,
  a: 50,
  b: 38,
} as const;

export interface TierBandConfig {
  from: number;
  to: number;
  label: string;
  bgClass: string;
  textClass: string;
}

/** 天梯色带：色相与 getTierGrade 徽标保持一致（S+ 琥珀 / S 玫红 / A+ 紫 / A 天蓝 / B 翠绿） */
export const TIER_BANDS: TierBandConfig[] = [
  {
    from: 100,
    to: GRADE_THRESHOLDS.sPlus,
    label: 'S+ 旗舰',
    bgClass: 'bg-amber-500/[0.055] dark:bg-amber-400/[0.065]',
    textClass: 'text-amber-700 dark:text-amber-300',
  },
  {
    from: GRADE_THRESHOLDS.sPlus,
    to: GRADE_THRESHOLDS.s,
    label: 'S 顶尖',
    bgClass: 'bg-rose-500/[0.045] dark:bg-rose-400/[0.05]',
    textClass: 'text-rose-700 dark:text-rose-300',
  },
  {
    from: GRADE_THRESHOLDS.s,
    to: GRADE_THRESHOLDS.aPlus,
    label: 'A+ 优秀',
    bgClass: 'bg-violet-500/[0.04] dark:bg-violet-400/[0.05]',
    textClass: 'text-violet-700 dark:text-violet-300',
  },
  {
    from: GRADE_THRESHOLDS.aPlus,
    to: GRADE_THRESHOLDS.a,
    label: 'A 主流',
    bgClass: 'bg-transparent',
    textClass: 'text-sky-700 dark:text-sky-300',
  },
  {
    from: GRADE_THRESHOLDS.a,
    to: GRADE_THRESHOLDS.b,
    label: 'B 甜点',
    bgClass: 'bg-emerald-500/[0.035] dark:bg-emerald-400/[0.04]',
    textClass: 'text-emerald-700 dark:text-emerald-300',
  },
];

export function getTierGrade(score: number): {
  grade: 'S+' | 'S' | 'A+' | 'A' | 'B' | 'C';
  colorClass: string;
} {
  if (score >= GRADE_THRESHOLDS.sPlus)
    return {
      grade: 'S+',
      colorClass:
        'text-amber-700 bg-amber-50 border-amber-300 dark:text-amber-300 dark:bg-amber-500/15 dark:border-amber-400/35',
    };
  if (score >= GRADE_THRESHOLDS.s)
    return {
      grade: 'S',
      colorClass:
        'text-rose-700 bg-rose-50 border-rose-300 dark:text-rose-300 dark:bg-rose-500/15 dark:border-rose-400/35',
    };
  if (score >= GRADE_THRESHOLDS.aPlus)
    return {
      grade: 'A+',
      colorClass:
        'text-violet-700 bg-violet-50 border-violet-300 dark:text-violet-300 dark:bg-violet-500/15 dark:border-violet-400/35',
    };
  if (score >= GRADE_THRESHOLDS.a)
    return {
      grade: 'A',
      colorClass:
        'text-sky-700 bg-sky-50 border-sky-300 dark:text-sky-300 dark:bg-sky-500/15 dark:border-sky-400/35',
    };
  if (score >= GRADE_THRESHOLDS.b)
    return {
      grade: 'B',
      colorClass:
        'text-emerald-700 bg-emerald-50 border-emerald-300 dark:text-emerald-300 dark:bg-emerald-500/15 dark:border-emerald-400/35',
    };
  return {
    grade: 'C',
    colorClass:
      'text-ink-2 bg-surface-3 border-line-1 dark:text-slate-300',
  };
}

/**
 * 天梯图核心防重叠碰撞排版引擎：
 * 1. 按当前维度分数将分数映射到理想纵坐标 idealY = (maxTick - score) * pxPerPoint + topPadding
 * 2. 每一列独立执行自上而下的贪心推挤：y[i] = Math.max(idealY[i], y[i-1] + cardHeight + gap)
 * 3. 返回实际渲染坐标与偏移状态，供前端渲染卡片与左侧精确刻度引导线
 */
export function computeLadderLayout(
  models: LLMModel[],
  dimension: DimensionKey,
  mode: AudienceMode
): LadderLayoutResult {
  const cardHeight = mode === 'dev' ? 92 : 84;
  const cardGap = 14;
  const minStep = cardHeight + cardGap;
  const topPadding = 28;
  const bottomPadding = 52;

  const scoredModels: Array<{ model: LLMModel; score: number }> = [];
  let excludedCount = 0;

  for (const m of models) {
    const score = getActiveScore(m, dimension, mode);
    if (score === null || Number.isNaN(score)) {
      excludedCount += 1;
    } else {
      scoredModels.push({ model: m, score });
    }
  }

  // 全局排名（按当前维度降序）
  scoredModels.sort((a, b) => b.score - a.score);
  const globalRankMap = new Map<string, number>();
  scoredModels.forEach((item, idx) => {
    globalRankMap.set(item.model.id, idx + 1);
  });

  const maxObserved =
    scoredModels.length > 0
      ? Math.max(...scoredModels.map((x) => x.score))
      : 100;
  // 纵轴上限跟随实测最高分：留 3 分余量并向上取整到 5 的倍数，最低不低于 90
  const maxScoreTick = Math.min(
    100,
    Math.max(90, Math.ceil((maxObserved + 3) / 5) * 5)
  );
  const minObserved =
    scoredModels.length > 0
      ? Math.min(...scoredModels.map((x) => x.score))
      : 0;
  const minScoreTick = Math.max(0, Math.floor((minObserved - 5) / 10) * 10);
  const scoreSpan = Math.max(30, maxScoreTick - minScoreTick);

  // 动态控制每分像素高度，保证刻度疏密恰当
  const pxPerPoint = scoreSpan <= 55 ? 11.5 : scoreSpan <= 75 ? 9.5 : 8.5;

  const columns: Record<TierColumn, PositionedModel[]> = {
    overseas_closed: [],
    domestic_closed: [],
    open_source: [],
    edge_local: [],
  };

  let maxBottomY = topPadding + scoreSpan * pxPerPoint;

  for (const col of TIER_COLUMNS) {
    const colItems = scoredModels
      .filter((item) => item.model.tier_column === col.key)
      .sort((a, b) => b.score - a.score);

    let prevY = -Infinity;
    const positioned: PositionedModel[] = colItems.map((item, idx) => {
      const idealY = Math.round(
        topPadding + (maxScoreTick - item.score) * pxPerPoint
      );
      const actualY = idx === 0 ? idealY : Math.max(idealY, prevY + minStep);
      prevY = actualY;
      maxBottomY = Math.max(maxBottomY, actualY + cardHeight);

      return {
        model: item.model,
        score: item.score,
        idealY,
        actualY,
        displaced: Math.abs(actualY - idealY) > 4,
        rankInColumn: idx + 1,
        globalRank: globalRankMap.get(item.model.id) ?? idx + 1,
      };
    });

    columns[col.key] = positioned;
  }

  return {
    columns,
    canvasHeight: Math.max(640, Math.round(maxBottomY + bottomPadding)),
    topPadding,
    pxPerPoint,
    minScoreTick,
    maxScoreTick,
    cardHeight,
    excludedCount,
  };
}
