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
          title: '美国大模型综合排行榜',
          subtitle:
            '覆盖 OpenAI · Anthropic · Google · xAI · Meta · NVIDIA · Amazon · IBM 现行模型',
          bannerGradient: 'bg-surface-2',
          iconBg: 'bg-surface-3 text-ink-2',
          watermark: '美国大模型综合排行榜',
        }
      : scope === 'CN'
        ? {
            title: '中国大模型综合排行榜',
            subtitle:
              '覆盖 阿里云通义 · DeepSeek · 智谱 · Kimi · 豆包 · 腾讯混元 · MiniMax · 阶跃 · 百度 · 小米 · 蚂蚁百灵 · 讯飞 · 商汤 · 面壁 · 美团',
            bannerGradient: 'bg-surface-2',
            iconBg: 'bg-surface-3 text-ink-2',
            watermark: '中国大模型综合排行榜',
          }
        : {
            title: 'Artificial Analysis (AA) 官方综合总榜',
            subtitle:
              '严格依据 Artificial Analysis Intelligence Index 原始分与官方排名，不混入其他榜单加权',
            bannerGradient: 'bg-surface-2',
            iconBg: 'bg-surface-3 text-ink-2',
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
      <ArrowUp className="h-3 w-3 text-accent" />
    ) : (
      <ArrowDown className="h-3 w-3 text-rust" />
    );
  };

  const podiumStyles = [
    {
      medal: '1',
      label: 'NO.1 领跑旗舰',
      ring: 'border-rust/45 bg-rust-soft shadow-sm',
      scoreCls: 'text-rust',
    },
    {
      medal: '2',
      label: 'NO.2 顶尖主力',
      ring: 'border-accent/40 bg-accent-soft',
      scoreCls: 'text-accent',
    },
    {
      medal: '3',
      label: 'NO.3 梯队前三',
      ring: 'border-amber-400/50 bg-amber-50 dark:bg-amber-950/30',
      scoreCls: 'text-amber-700 dark:text-amber-300',
    },
  ];

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 pb-28 sm:px-8">
      <div className="overflow-x-auto rounded-xl border border-line-1 bg-surface-1 shadow-xs transition-colors">
        <div
          ref={exportRef}
          className="min-w-[1060px] bg-surface-1 text-ink-1"
        >
          {/* 顶部标题带与阵营快筛 */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 border-b border-line-1 px-6 py-4 ${scopeMeta.bannerGradient}`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${scopeMeta.iconBg}`}
              >
                <Trophy className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold tracking-tight text-ink-1">
                    {scopeMeta.title}
                  </h2>
                  <span className="rounded-sm bg-ai-soft px-2 py-0.5 font-mono text-xs font-semibold text-ai ring-1 ring-ai/20 dark:text-indigo-300">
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
                    ? 'bg-accent text-surface-1 shadow-xs'
                    : 'border border-line-1 bg-surface-card text-ink-2 shadow-xs hover:bg-hover-soft hover:text-ink-1'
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
                        : 'border-line-1 bg-surface-card text-ink-2 shadow-xs hover:bg-hover-soft hover:text-ink-1'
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
            <div className="grid grid-cols-3 gap-4 border-b border-line-1 bg-surface-2/70 px-6 py-4">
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
                    className={`animate-card-in group cursor-pointer rounded-lg border p-4 shadow-xs transition duration-160 hover:-translate-y-0.5 hover:shadow-sm ${st.ring}`}
                    style={{ animationDelay: `${i * 70}ms` }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink-3">
                        <span>{st.medal}</span>
                        <span>{st.label}</span>
                      </span>
                      {model.scores.aa_official_rank ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ai-soft px-2 py-0.5 font-mono text-xs font-semibold text-ai dark:text-indigo-300">
                          <Crown className="h-2.5 w-2.5" />
                          <span>AA #{model.scores.aa_official_rank}</span>
                        </span>
                      ) : (
                        colCfg && (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${colCfg.badgeClass}`}
                          >
                            {colCfg.label}
                          </span>
                        )
                      )}
                    </div>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-base font-semibold tracking-tight text-ink-1">
                          {model.name}
                        </div>
                        <div className="mt-0.5 text-xs text-ink-3">
                          {model.region === 'US'
                            ? 'US · '
                            : model.region === 'CN'
                              ? 'CN · '
                              : '全球 · '}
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
                          className={`font-mono text-2xl font-semibold tracking-tight tabular-nums ${st.scoreCls}`}
                        >
                          {aaRaw.toFixed(1)}
                        </div>
                        <div className="text-xs font-medium text-ink-3">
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
              <tr className="border-b border-line-1 bg-surface-2 text-xs font-semibold text-ink-3">
                <th className="w-20 py-3.5 pl-6 pr-2">排名</th>
                <th className="min-w-[226px] px-2.5 py-3.5">模型 / 厂商 / 阵营</th>
                <th className="w-44 px-2.5 py-3.5">
                  <button
                    type="button"
                    onClick={() => handleSort('aa_overall')}
                    className="inline-flex items-center gap-1 font-semibold text-ink-1 hover:underline"
                  >
                    <span>AA 指数分 (官方)</span>
                    {renderSortIcon('aa_overall')}
                  </button>
                </th>
                <th className="w-24 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('aa_intelligence')}
                    className="inline-flex items-center gap-1 hover:text-ink-1"
                  >
                    <span>AA 标化</span>
                    {renderSortIcon('aa_intelligence')}
                  </button>
                </th>
                <th className="w-20 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('coding')}
                    className="inline-flex items-center gap-1 hover:text-ink-1"
                  >
                    <span>编程</span>
                    {renderSortIcon('coding')}
                  </button>
                </th>
                <th className="w-20 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('reasoning')}
                    className="inline-flex items-center gap-1 hover:text-ink-1"
                  >
                    <span>推理</span>
                    {renderSortIcon('reasoning')}
                  </button>
                </th>
                <th className="w-20 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('arena')}
                    className="inline-flex items-center gap-1 hover:text-ink-1"
                  >
                    <span>体感</span>
                    {renderSortIcon('arena')}
                  </button>
                </th>
                <th className="w-20 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('chinese')}
                    className="inline-flex items-center gap-1 hover:text-ink-1"
                  >
                    <span>中文</span>
                    {renderSortIcon('chinese')}
                  </button>
                </th>
                <th className="w-24 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('price')}
                    className="inline-flex items-center gap-1 hover:text-ink-1"
                  >
                    <span>混合价</span>
                    {renderSortIcon('price')}
                  </button>
                </th>
                <th className="w-24 px-2 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('speed_tps')}
                    className="inline-flex items-center gap-1 hover:text-ink-1"
                  >
                    <span>速度</span>
                    {renderSortIcon('speed_tps')}
                  </button>
                </th>
                <th className="w-24 py-3.5 pr-5 pl-1 text-right">操作</th>
              </tr>
            </thead>

            <tbody className="animate-fade-in divide-y divide-line-2">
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
                          ? 'bg-accent-soft hover:bg-accent-soft'
                          : isPkSelected
                            ? 'bg-surface-3 hover:bg-surface-3'
                            : isVramHighlighted
                              ? 'bg-emerald-50/45 hover:bg-emerald-50/80 dark:bg-emerald-500/8 dark:hover:bg-emerald-500/14'
                              : 'hover:bg-hover-soft'
                    }`}
                  >
                    {/* 排名 + 梯队徽章 */}
                    <td className="py-3 pl-6 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex h-6 w-7 items-center justify-center rounded-sm font-mono text-xs font-semibold tabular-nums ${
                            rank === 1
                              ? 'bg-rust text-surface-1'
                              : rank === 2
                                ? 'bg-accent-soft text-accent'
                                : rank === 3
                                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                  : 'text-ink-3'
                          }`}
                        >
                          {rank}
                        </span>
                        <span
                          className={`rounded-sm border px-1 py-0.5 font-mono text-xs font-semibold ${tier.colorClass}`}
                        >
                          {tier.grade}
                        </span>
                      </div>
                    </td>

                    {/* 模型名称 + 阵营 + 标签 */}
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink-1">
                          {model.name}
                        </span>
                        {colCfg && (
                          <span
                            className={`rounded-full border px-1.5 py-0.5 text-xs font-semibold ${colCfg.badgeClass}`}
                          >
                            {colCfg.label}
                          </span>
                        )}
                        {model.scores.is_preliminary && (
                          <span className="rounded-sm bg-stone-100 px-1 py-0.5 text-xs font-medium text-slate-500 dark:bg-white/8 dark:text-slate-300">
                            初评
                          </span>
                        )}
                        {model.is_archived && (
                          <span className="rounded-sm bg-surface-3 px-1.5 py-0.5 text-xs font-medium text-ink-2">
                            归档
                          </span>
                        )}
                        {(model.hub_resources?.huggingface ||
                          model.hub_resources?.modelscope) && (
                          <span className="rounded-sm bg-ai-soft px-1.5 py-0.5 text-xs font-semibold text-ai dark:text-indigo-300">
                            HF·魔搭
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-3">
                        <span>
                          {model.region === 'US'
                            ? 'US · '
                            : model.region === 'CN'
                              ? 'CN · '
                              : '全球 · '}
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
                            className="inline-flex items-center gap-1 rounded-sm bg-emerald-100 px-1.5 py-0.5 font-medium text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200"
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
                          <span className="text-sm font-semibold text-ink-1">
                            {relPct !== null
                              ? `${relPct.toFixed(1)}%`
                              : aaRaw.toFixed(1)}
                          </span>
                        </div>
                        {aaOfficialRank ? (
                          <span className="rounded-sm bg-ai-soft px-1.5 py-0.5 text-xs font-semibold text-ai ring-1 ring-ai/20 dark:text-indigo-300">
                            AA #{aaOfficialRank}
                          </span>
                        ) : relPct !== null ? (
                          <span className="text-xs text-slate-400">
                            {aaRaw.toFixed(1)}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-200/80 dark:bg-white/[0.07]">
                        <div
                          className="animate-bar-grow h-full rounded-full bg-accent transition-[width] duration-220"
                          style={{
                            width: `${Math.min(100, (aaRaw / maxAaRaw) * 100)}%`,
                          }}
                        />
                      </div>
                    </td>

                    {/* AA 标准化分 */}
                    <td className="px-2 py-3 text-right font-mono font-semibold tabular-nums text-ink-1">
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
                    <td className="px-2 py-3 text-right font-mono font-semibold tabular-nums text-ink-2">
                      {formatPriceCompact(blendedPrice)}
                    </td>

                    {/* 输出速度 TPS */}
                    <td className="px-2 py-3 text-right font-mono tabular-nums text-ink-3">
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
                          className={`rounded-sm p-1 transition ${
                            isAnchor
                              ? 'bg-rust text-surface-1'
                              : 'bg-surface-3 text-ink-3 hover:bg-hover-soft hover:text-ink-1'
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
                          className={`inline-flex items-center gap-0.5 rounded-sm px-1.5 py-0.5 text-xs font-semibold transition ${
                            isPkSelected
                              ? 'bg-rust text-surface-1'
                              : 'bg-surface-3 text-ink-2 hover:bg-hover-soft hover:text-ink-1'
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
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-1 bg-surface-2 px-6 py-2.5 text-xs text-ink-3">
            <span>
              点击表头可按任意指标升降序重排 · 点击模型行查看六维雷达图与 HF / 魔搭下载命令 · 圆点表示来自 Artificial Analysis 实时抓取
            </span>
            <span className="font-mono text-xs tabular-nums text-ink-3">
              AI 大模型天梯榜 · {scopeMeta.watermark} · {updatedDate}
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
