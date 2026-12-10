import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Copy,
  Crosshair,
  Crown,
  Swords,
  Trophy,
} from 'lucide-react';
import type { RefObject } from 'react';
import { useMemo, useState } from 'react';
import type { AudienceMode, LLMModel, TierColumn } from '../types/model';
import { TIER_COLUMNS } from '../types/model';
import {
  formatPriceCompact,
  getBlendedPrice,
  getRelativePercent,
  getTierGrade,
} from '../utils/ladderLayout';
import { matchModelVram } from '../utils/vramFilter';

type SortField =
  | 'aa_overall'
  | 'aa_intelligence'
  | 'public_overall'
  | 'dev_overall'
  | 'coding'
  | 'reasoning'
  | 'arena'
  | 'chinese'
  | 'value_score'
  | 'price'
  | 'speed_tps';

export type RankingScope = 'global' | 'US' | 'CN';

interface AaRankingTableProps {
  exportRef: RefObject<HTMLDivElement | null>;
  scope: RankingScope;
  models: LLMModel[];
  mode: AudienceMode;
  updatedDate: string;
  anchorModel: LLMModel | null;
  pkModels: LLMModel[];
  selectedVramGb: number | null;
  onSelectDetail: (model: LLMModel) => void;
  onToggleAnchor: (model: LLMModel) => void;
  onTogglePk: (model: LLMModel) => void;
}

function getSortValue(m: LLMModel, field: SortField): number {
  switch (field) {
    case 'aa_overall':
      return m.scores.raw_benchmarks?.aa_intelligence ?? m.scores.aa_overall ?? -1;
    case 'aa_intelligence':
      return m.scores.sub_scores.aa_intelligence ?? -1;
    case 'public_overall':
      return m.scores.public_overall;
    case 'dev_overall':
      return m.scores.dev_overall;
    case 'coding':
      return m.scores.sub_scores.coding ?? -1;
    case 'reasoning':
      return m.scores.sub_scores.reasoning ?? -1;
    case 'arena':
      return m.scores.sub_scores.arena ?? -1;
    case 'chinese':
      return m.scores.sub_scores.chinese ?? -1;
    case 'value_score':
      return m.scores.value_score;
    case 'price':
      return getBlendedPrice(m);
    case 'speed_tps':
      return m.dev_meta.speed_tps;
  }
}

export function AaRankingTable({
  exportRef,
  scope,
  models,
  mode,
  updatedDate,
  anchorModel,
  pkModels,
  selectedVramGb,
  onSelectDetail,
  onToggleAnchor,
  onTogglePk,
}: AaRankingTableProps) {
  const [sortField, setSortField] = useState<SortField>('aa_overall');
  const [sortAsc, setSortAsc] = useState(false);
  const [columnFilter, setColumnFilter] = useState<TierColumn | 'all'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const scopedModels = useMemo(() => {
    if (scope === 'global') return models;
    return models.filter((m) => m.region === scope);
  }, [models, scope]);

  const scopeMeta =
    scope === 'US'
      ? {
          title: '🇺🇸 美国大模型综合排行榜',
          subtitle:
            '覆盖 OpenAI · Anthropic · Google · xAI · Meta · NVIDIA · Amazon · IBM 现行模型',
          bannerGradient:
            'from-sky-50/80 via-surface-2 to-surface-2 dark:from-sky-950/35 dark:via-surface-2 dark:to-surface-2',
          iconBg: 'bg-sky-600/12 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
          watermark: '美国大模型综合排行榜',
        }
      : scope === 'CN'
        ? {
            title: '🇨🇳 中国大模型综合排行榜',
            subtitle:
              '覆盖 阿里云通义 · DeepSeek · 智谱 · Kimi · 豆包 · 腾讯混元 · MiniMax · 阶跃 · 百度 · 小米 · 蚂蚁百灵 · 讯飞 · 商汤 · 面壁 · 美团',
            bannerGradient:
              'from-rose-50/80 via-amber-50/30 to-surface-2 dark:from-rose-950/30 dark:via-surface-2 dark:to-surface-2',
            iconBg: 'bg-rose-600/12 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
            watermark: '中国大模型综合排行榜',
          }
        : {
            title: 'Artificial Analysis (AA) 官方综合总榜',
            subtitle:
              '严格依据 Artificial Analysis Intelligence Index 原始分与官方排名，不混入其他榜单加权',
            bannerGradient:
              'from-indigo-50/80 via-surface-2 to-surface-2 dark:from-indigo-950/35 dark:via-surface-2 dark:to-surface-2',
            iconBg:
              'bg-indigo-600/12 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
            watermark: 'AA 官方综合排行',
          };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === 'price');
    }
  };

  const sortedModels = useMemo(() => {
    const base =
      columnFilter === 'all'
        ? scopedModels
        : scopedModels.filter((m) => m.tier_column === columnFilter);

    return [...base].sort((a, b) => {
      const va = getSortValue(a, sortField);
      const vb = getSortValue(b, sortField);
      if (va !== vb) {
        return sortAsc ? va - vb : vb - va;
      }
      const ra = a.scores.aa_official_rank ?? 9999;
      const rb = b.scores.aa_official_rank ?? 9999;
      return ra - rb;
    });
  }, [scopedModels, columnFilter, sortField, sortAsc]);

  const maxAaRaw = useMemo(() => {
    const vals = scopedModels.map(
      (m) => m.scores.raw_benchmarks?.aa_intelligence ?? m.scores.aa_overall ?? 0
    );
    return Math.max(...vals, 60);
  }, [scopedModels]);

  const anchorAaScore = anchorModel
    ? anchorModel.scores.raw_benchmarks?.aa_intelligence ??
      anchorModel.scores.aa_overall ??
      null
    : null;

  const topThree = sortedModels.slice(0, 3);

  const handleCopyOllama = async (
    e: React.MouseEvent,
    id: string,
    cmd: string
  ) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 opacity-35" />;
    }
    return sortAsc ? (
      <ArrowUp className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
    ) : (
      <ArrowDown className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
    );
  };

  const podiumStyles = [
    {
      medal: '🥇',
      label: 'NO.1 领跑旗舰',
      ring: 'border-amber-300/80 bg-gradient-to-br from-amber-50/80 via-white to-white dark:border-amber-400/35 dark:from-amber-500/12 dark:via-surface-2 dark:to-surface-2',
      scoreCls: 'text-ink-1',
    },
    {
      medal: '🥈',
      label: 'NO.2 顶尖主力',
      ring: 'border-stone-300/90 bg-gradient-to-br from-stone-100/75 via-white to-white dark:border-white/12 dark:from-white/[0.06] dark:via-surface-2 dark:to-surface-2',
      scoreCls: 'text-ink-1',
    },
    {
      medal: '🥉',
      label: 'NO.3 梯队前三',
      ring: 'border-orange-300/75 bg-gradient-to-br from-orange-50/70 via-white to-white dark:border-orange-400/25 dark:from-orange-500/10 dark:via-surface-2 dark:to-surface-2',
      scoreCls: 'text-ink-1',
    },
  ];

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-4 pb-28 sm:px-6">
      <div className="overflow-x-auto rounded-2xl border border-line-1 bg-surface-1 shadow-[0_6px_24px_rgba(15,23,42,0.05)] transition-colors dark:shadow-[0_14px_44px_rgba(0,0,0,0.5)]">
        <div
          ref={exportRef}
          className="min-w-[1060px] bg-surface-1 text-ink-1"
        >
          {/* 顶部标题带与阵营快筛 */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/80 bg-gradient-to-r px-6 py-4 dark:border-white/[0.07] ${scopeMeta.bannerGradient}`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${scopeMeta.iconBg}`}
              >
                <Trophy className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[15px] font-extrabold tracking-tight text-ink-1">
                    {scopeMeta.title}
                  </h2>
                  <span className="rounded-md bg-indigo-600/10 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-700 ring-1 ring-indigo-500/20 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-400/25">
                    纯 AA 原始分 · 官方排行
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-ink-3">
                  {scopeMeta.subtitle} · 共{' '}
                  <strong className="font-mono tabular-nums text-ink-1">
                    {sortedModels.length}
                  </strong>{' '}
                  款 · {updatedDate}
                </p>
              </div>
            </div>

            {/* 阵营快速筛选胶囊 */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setColumnFilter('all')}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  columnFilter === 'all'
                    ? 'bg-slate-900 text-white shadow-2xs dark:bg-white dark:text-slate-950'
                    : 'border border-stone-200 bg-white text-slate-600 hover:bg-stone-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]'
                }`}
              >
                全部 ({scopedModels.length})
              </button>
              {TIER_COLUMNS.map((col) => {
                const count = scopedModels.filter(
                  (m) => m.tier_column === col.key
                ).length;
                if (count === 0) return null;
                const active = columnFilter === col.key;
                return (
                  <button
                    key={col.key}
                    type="button"
                    onClick={() => setColumnFilter(col.key)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? col.badgeClass
                        : 'border-stone-200 bg-white text-slate-600 hover:bg-stone-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {col.label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* 领奖台 Top 3 聚焦卡片带 */}
          {topThree.length >= 3 && (
            <div className="grid grid-cols-3 gap-3.5 border-b border-line-1 bg-surface-2/70 px-6 py-4">
              {topThree.map((model, i) => {
                const st = podiumStyles[i];
                const aaRaw =
                  model.scores.raw_benchmarks?.aa_intelligence ??
                  model.scores.aa_overall ??
                  0;
                const colCfg = TIER_COLUMNS.find(
                  (c) => c.key === model.tier_column
                );
                return (
                  <div
                    key={model.id}
                    onClick={() => onSelectDetail(model)}
                    className={`animate-card-in group cursor-pointer rounded-xl border p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:shadow-md dark:shadow-none ${st.ring}`}
                    style={{ animationDelay: `${i * 70}ms` }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-ink-3">
                        <span>{st.medal}</span>
                        <span>{st.label}</span>
                      </span>
                      {model.scores.aa_official_rank ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600/10 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                          <Crown className="h-2.5 w-2.5" />
                          <span>AA #{model.scores.aa_official_rank}</span>
                        </span>
                      ) : (
                        colCfg && (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${colCfg.badgeClass}`}
                          >
                            {colCfg.label}
                          </span>
                        )
                      )}
                    </div>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-[15px] font-extrabold tracking-tight text-ink-1">
                          {model.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-ink-3">
                          {model.region === 'US'
                            ? '🇺🇸 '
                            : model.region === 'CN'
                              ? '🇨🇳 '
                              : '🌍 '}
                          {model.provider} ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatPriceCompact(getBlendedPrice(model))}
                          </span>{' '}
                          ·{' '}
                          <span className="font-mono tabular-nums">
                            {model.dev_meta.speed_tps} t/s
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div
                          className={`font-mono text-2xl font-black tracking-tight tabular-nums ${st.scoreCls}`}
                        >
                          {aaRaw.toFixed(1)}
                        </div>
                        <div className="text-[10px] font-medium text-ink-3">
                          AA Index
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 综合总榜表格 */}
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line-1 bg-surface-2 text-[11px] font-semibold text-ink-3">
                <th className="w-20 py-3.5 pl-6 pr-2">排名</th>
                <th className="min-w-[226px] px-2.5 py-3.5">模型 / 厂商 / 阵营</th>
                <th className="w-44 px-2.5 py-3.5">
                  <button
                    type="button"
                    onClick={() => handleSort('aa_overall')}
                    className="inline-flex items-center gap-1 font-bold text-indigo-700 hover:text-indigo-900 dark:text-indigo-300 dark:hover:text-indigo-200"
                  >
                    <span>AA 指数分 (官方)</span>
                    {renderSortIcon('aa_overall')}
                  </button>
                </th>
                <th className="w-24 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('aa_intelligence')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>AA 标化</span>
                    {renderSortIcon('aa_intelligence')}
                  </button>
                </th>
                <th className="w-20 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('coding')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>编程</span>
                    {renderSortIcon('coding')}
                  </button>
                </th>
                <th className="w-20 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('reasoning')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>推理</span>
                    {renderSortIcon('reasoning')}
                  </button>
                </th>
                <th className="w-20 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('arena')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>体感</span>
                    {renderSortIcon('arena')}
                  </button>
                </th>
                <th className="w-20 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('chinese')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>中文</span>
                    {renderSortIcon('chinese')}
                  </button>
                </th>
                <th className="w-24 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('price')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>混合价</span>
                    {renderSortIcon('price')}
                  </button>
                </th>
                <th className="w-24 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('speed_tps')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>速度</span>
                    {renderSortIcon('speed_tps')}
                  </button>
                </th>
                <th className="w-24 py-3.5 pr-5 pl-1 text-right">操作</th>
              </tr>
            </thead>

            <tbody className="animate-fade-in divide-y divide-stone-200/65 dark:divide-white/[0.05]">
              {sortedModels.map((model, idx) => {
                const rank = idx + 1;
                const aaRaw =
                  model.scores.raw_benchmarks?.aa_intelligence ??
                  model.scores.aa_overall ??
                  0;
                const aaOfficialRank = model.scores.aa_official_rank;
                const aaSub = model.scores.sub_scores.aa_intelligence;
                const isAaLive =
                  model.scores.benchmark_details?.aa_intelligence?.origin ===
                  'live';
                const tier = getTierGrade(aaSub ?? aaRaw);
                const colCfg = TIER_COLUMNS.find(
                  (c) => c.key === model.tier_column
                );
                const relPct = getRelativePercent(aaRaw, anchorAaScore);
                const blendedPrice = getBlendedPrice(model);
                const isAnchor = anchorModel?.id === model.id;
                const pkIdx = pkModels.findIndex((m) => m.id === model.id);
                const isPkSelected = pkIdx !== -1;

                const vramMatch = matchModelVram(model, selectedVramGb);
                const isVramDimmed =
                  mode === 'dev' && vramMatch.status === 'incompatible';
                const isVramHighlighted =
                  mode === 'dev' &&
                  (vramMatch.status === 'direct' ||
                    vramMatch.status === 'distilled');

                return (
                  <tr
                    key={model.id}
                    onClick={() => onSelectDetail(model)}
                    className={`group cursor-pointer transition-colors ${
                      isVramDimmed
                        ? 'opacity-25 grayscale hover:opacity-65'
                        : isAnchor
                          ? 'bg-amber-50/70 hover:bg-amber-50 dark:bg-amber-500/10 dark:hover:bg-amber-500/15'
                          : isPkSelected
                            ? 'bg-indigo-50/65 hover:bg-indigo-50 dark:bg-indigo-500/12 dark:hover:bg-indigo-500/18'
                            : isVramHighlighted
                              ? 'bg-emerald-50/45 hover:bg-emerald-50/80 dark:bg-emerald-500/8 dark:hover:bg-emerald-500/14'
                              : 'hover:bg-stone-50/90 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    {/* 排名 + 梯队徽章 */}
                    <td className="py-3 pl-6 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex h-6 w-7 items-center justify-center rounded-md font-mono text-xs font-extrabold tabular-nums ${
                            rank === 1
                              ? 'bg-amber-400/20 text-amber-700 dark:text-amber-300'
                              : rank === 2
                                ? 'bg-stone-200/80 text-slate-700 dark:bg-white/10 dark:text-slate-200'
                                : rank === 3
                                  ? 'bg-orange-400/20 text-orange-700 dark:text-orange-300'
                                  : 'text-ink-3'
                          }`}
                        >
                          {rank}
                        </span>
                        <span
                          className={`rounded border px-1 py-0.2 font-mono text-[10px] font-bold ${tier.colorClass}`}
                        >
                          {tier.grade}
                        </span>
                      </div>
                    </td>

                    {/* 模型名称 + 阵营 + 标签 */}
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-bold tracking-[-0.01em] text-ink-1">
                          {model.name}
                        </span>
                        {colCfg && (
                          <span
                            className={`rounded-full border px-1.5 py-0.2 text-[10px] font-semibold ${colCfg.badgeClass}`}
                          >
                            {colCfg.label}
                          </span>
                        )}
                        {model.scores.is_preliminary && (
                          <span className="rounded bg-stone-100 px-1 py-0.2 text-[10px] font-medium text-slate-500 dark:bg-white/8 dark:text-slate-300">
                            初评
                          </span>
                        )}
                        {model.is_archived && (
                          <span className="rounded bg-amber-50 px-1 py-0.2 text-[10px] font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                            归档
                          </span>
                        )}
                        {(model.hub_resources?.huggingface ||
                          model.hub_resources?.modelscope) && (
                          <span className="rounded bg-violet-50 px-1.5 py-0.2 text-[10px] font-semibold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                            HF·魔搭
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-ink-3">
                        <span>
                          {model.region === 'US'
                            ? '🇺🇸 '
                            : model.region === 'CN'
                              ? '🇨🇳 '
                              : '🌍 '}
                          {model.provider}
                        </span>
                        <span className="text-stone-300 dark:text-slate-600">·</span>
                        <span className="font-mono tabular-nums text-ink-3">
                          {model.release_date}
                        </span>
                        <span className="text-stone-300 dark:text-slate-600">·</span>
                        <span className="font-mono tabular-nums text-ink-3">
                          {model.dev_meta.context_window_k >= 1000
                            ? `${(model.dev_meta.context_window_k / 1000).toFixed(0)}M ctx`
                            : `${model.dev_meta.context_window_k}K ctx`}
                        </span>
                        {isVramHighlighted && vramMatch.ollamaCmd && (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleCopyOllama(
                                e,
                                model.id,
                                vramMatch.ollamaCmd!
                              )
                            }
                            className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.2 font-medium text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200"
                          >
                            {copiedId === model.id ? (
                              <>
                                <Check className="h-2.5 w-2.5" />
                                <span>已复制</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-2.5 w-2.5" />
                                <span>{vramMatch.matchedLabel}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </td>

                    {/* 纯 AA 指数原始分 + 官方排名徽标 + 进度条 */}
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isAaLive
                                ? 'bg-emerald-500 dark:bg-emerald-400'
                                : 'bg-stone-300 dark:bg-slate-600'
                            }`}
                            title={
                              isAaLive
                                ? 'Artificial Analysis 实时抓取'
                                : 'AA 基线参考'
                            }
                          />
                          <span className="text-[14px] font-extrabold text-indigo-700 dark:text-indigo-300">
                            {relPct !== null
                              ? `${relPct.toFixed(1)}%`
                              : aaRaw.toFixed(1)}
                          </span>
                        </div>
                        {aaOfficialRank ? (
                          <span className="rounded bg-indigo-50 px-1.5 py-0.2 text-[10px] font-bold text-indigo-700 ring-1 ring-indigo-500/20 dark:bg-indigo-500/20 dark:text-indigo-200 dark:ring-indigo-400/25">
                            AA #{aaOfficialRank}
                          </span>
                        ) : relPct !== null ? (
                          <span className="text-[10px] text-slate-400">
                            {aaRaw.toFixed(1)}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-200/80 dark:bg-white/[0.07]">
                        <div
                          className="animate-bar-grow h-full rounded-full bg-gradient-to-r from-indigo-600 via-sky-500 to-emerald-400 transition-[width] duration-700 ease-out"
                          style={{
                            width: `${Math.min(100, (aaRaw / maxAaRaw) * 100)}%`,
                          }}
                        />
                      </div>
                    </td>

                    {/* AA 标准化分 */}
                    <td className="px-2 py-3 text-right font-mono font-bold tabular-nums text-ink-1">
                      {aaSub !== null ? aaSub.toFixed(1) : '-'}
                    </td>

                    {/* 四大辅助子分 */}
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-ink-2">
                      {model.scores.sub_scores.coding?.toFixed(1) ?? '-'}
                    </td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-ink-2">
                      {model.scores.sub_scores.reasoning?.toFixed(1) ?? '-'}
                    </td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-ink-2">
                      {model.scores.sub_scores.arena?.toFixed(1) ?? '-'}
                    </td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-ink-2">
                      {model.scores.sub_scores.chinese?.toFixed(1) ?? '-'}
                    </td>

                    {/* API 混合价 */}
                    <td className="px-2 py-3 text-right font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                      {formatPriceCompact(blendedPrice)}
                    </td>

                    {/* 输出速度 TPS */}
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-sky-700 dark:text-sky-300">
                      {model.dev_meta.speed_tps} t/s
                    </td>

                    {/* 快捷操作 */}
                    <td className="py-3 pr-6 pl-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleAnchor(model);
                          }}
                          title={isAnchor ? '取消 100% 基准线' : '设为 100% 基准'}
                          className={`rounded-md p-1 transition ${
                            isAnchor
                              ? 'bg-amber-500 text-white dark:bg-amber-400 dark:text-slate-950'
                              : 'bg-stone-100 text-slate-500 hover:bg-amber-100 hover:text-amber-700 dark:bg-white/[0.06] dark:text-slate-400 dark:hover:text-amber-300'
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
                          className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold transition ${
                            isPkSelected
                              ? pkIdx === 0
                                ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                                : 'bg-amber-500 text-white dark:bg-amber-400 dark:text-slate-950'
                              : 'bg-stone-100 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-indigo-500/20 dark:hover:text-indigo-300'
                          }`}
                        >
                          <Swords className="h-2.5 w-2.5" />
                          <span>
                            {isPkSelected ? (pkIdx === 0 ? 'A' : 'B') : 'PK'}
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {sortedModels.length === 0 && (
                <tr>
                  <td
                    colSpan={11}
                    className="py-14 text-center text-xs text-ink-3"
                  >
                    当前筛选条件下暂无符合的模型
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* 底部水印栏 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-1 bg-surface-2 px-6 py-2.5 text-[11px] text-ink-3">
            <span>
              点击表头可按任意指标升降序重排 · 点击模型行查看六维雷达图与 HF / 魔搭下载命令 · 🟢 表示来自 Artificial Analysis 实时抓取
            </span>
            <span className="font-mono text-[10px] tabular-nums text-ink-3">
              AI 大模型天梯榜 · {scopeMeta.watermark} · {updatedDate}
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
