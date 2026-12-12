import {
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  Globe,
  ShieldCheck,
  Sparkles,
  Swords,
  Terminal,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { ThemeMode } from '../hooks/useTheme';
import type { AudienceMode, LLMModel } from '../types/model';
import { TIER_COLUMNS } from '../types/model';
import { formatPriceCompact, getBlendedPrice } from '../utils/ladderLayout';
import { showToast } from '../utils/toast';
import { AnimatedNumber } from './AnimatedNumber';
import { RadarChart } from './RadarChart';

interface ModelDetailModalProps {
  model: LLMModel | null;
  theme: ThemeMode;
  initialMode: AudienceMode;
  isAnchor: boolean;
  isPkSelected: boolean;
  onClose: () => void;
  onToggleAnchor: (model: LLMModel) => void;
  onTogglePk: (model: LLMModel) => void;
}

function formatCount(n: number): string {
  if (!n || n <= 0) return '-';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 10_000).toFixed(1)}万`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function ModelDetailModal({
  model,
  theme,
  initialMode,
  isAnchor,
  isPkSelected,
  onClose,
  onToggleAnchor,
  onTogglePk,
}: ModelDetailModalProps) {
  const [tab, setTab] = useState<AudienceMode>(initialMode);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const panelRef = useDialogA11y(Boolean(model), onClose);

  if (!model) return null;

  const isDark = theme === 'dark';
  const colCfg = TIER_COLUMNS.find((c) => c.key === model.tier_column);
  const blendedPrice = getBlendedPrice(model);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast('已复制到剪贴板');
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const subRows: Array<{
    key: keyof typeof model.scores.sub_scores;
    label: string;
    rawUnit: string;
  }> = [
    { key: 'arena', label: '综合体感 (LMArena)', rawUnit: 'Elo' },
    { key: 'aa_intelligence', label: 'AA 智力指数 (AA)', rawUnit: 'Idx' },
    { key: 'reasoning', label: '逻辑推理 (LiveBench+AA)', rawUnit: '%' },
    { key: 'coding', label: '编程开发 (SWE+LCB+AA)', rawUnit: '%' },
    { key: 'chinese', label: '中文能力 (Arena CN)', rawUnit: '分' },
    { key: 'multimodal', label: '多模态视觉 (Vision)', rawUnit: '%' },
    { key: 'office', label: '办公文档 (GDPval)', rawUnit: '分' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${model.name} 模型详情`}
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm dark:bg-black/75"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="animate-dialog-in max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[24px] border border-line-1 bg-surface-1 shadow-2xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 头部 */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line-1 bg-surface-1/95 px-6 py-4 backdrop-blur-md">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-ink-1">
                {model.name}
              </h2>
              {colCfg && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${colCfg.badgeClass}`}
                >
                  {colCfg.label}
                </span>
              )}
              {model.scores.is_preliminary && (
                <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  初评（部分榜单待补齐）
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-ink-3">
              {model.provider} · 发布于{' '}
              <span className="font-mono text-slate-700 dark:text-slate-300">
                {model.release_date}
              </span>{' '}
              · 协议:{' '}
              <span className="text-slate-700 dark:text-slate-300">
                {model.dev_meta.license}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭模型详情"
            className="rounded-lg p-1.5 text-ink-3 transition hover:bg-surface-3 hover:text-ink-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 核心总分条 + 弹窗内视角切换 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-50/80 px-6 py-3 dark:border-slate-800/80 dark:bg-slate-950/50">
          <div className="flex items-center gap-4">
            <div>
              <div className="text-[10px] text-ink-3">
                大众综合分
              </div>
              <AnimatedNumber
                value={model.scores.public_overall}
                fromZero
                className="font-mono text-lg font-extrabold text-emerald-600 dark:text-emerald-300"
              />
            </div>
            <div className="h-7 w-px bg-slate-200 dark:bg-slate-800" />
            <div>
              <div className="text-[10px] text-ink-3">
                极客工程分
              </div>
              <AnimatedNumber
                value={model.scores.dev_overall}
                fromZero
                className="font-mono text-lg font-extrabold text-cyan-700 dark:text-cyan-300"
              />
            </div>
            <div className="h-7 w-px bg-slate-200 dark:bg-slate-800" />
            <div>
              <div className="text-[10px] text-ink-3">
                性价比分
              </div>
              <AnimatedNumber
                value={model.scores.value_score}
                fromZero
                className="font-mono text-lg font-extrabold text-amber-600 dark:text-amber-300"
              />
            </div>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-surface-card p-0.5 text-xs shadow-2xs dark:border-slate-700/80 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setTab('consumer')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                tab === 'consumer'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              <span>人话点评</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('dev')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                tab === 'dev'
                  ? 'bg-cyan-50 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-200'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Terminal className="h-3 w-3" />
              <span>硬核参数与部署</span>
            </button>
          </div>
        </div>

        {/* 内容区 */}
        <div className="p-6">
          {tab === 'consumer' ? (
            <div className="space-y-5">
              {/* 一句话点评 */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/25 dark:bg-emerald-500/5">
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  一句话选型点评
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                  {model.consumer_meta.one_liner}
                </p>
              </div>

              {/* 使用门槛 */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center gap-1.5 text-xs text-ink-3">
                    <Globe className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                    <span>国内访问方式</span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-ink-1">
                    {model.consumer_meta.access_type === 'direct_cn'
                      ? '🟢 国内直接访问'
                      : '🟡 需要网络代理'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center gap-1.5 text-xs text-ink-3">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>免费体验额度</span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-ink-1">
                    {model.consumer_meta.has_free_tier
                      ? '✅ 官方提供免费可用版'
                      : '💳 仅限付费订阅 / API'}
                  </div>
                </div>
              </div>

              {/* 擅长与不擅长 */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    👍 擅长场景
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {model.consumer_meta.best_for.map((item) => (
                      <span
                        key={item}
                        className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="text-xs font-semibold text-ink-3">
                    ⚠️ 不太适合
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(model.consumer_meta.not_for || ['暂无明显短板']).map(
                      (item) => (
                        <span
                          key={item}
                          className="rounded-md border border-slate-200 bg-surface-card px-2 py-1 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
                        >
                          {item}
                        </span>
                      )
                    )}
                  </div>
                </div>
              </div>

              {/* 官方体验入口 + 开源权重快速跳转 */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/70">
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      官方体验 / 文档地址
                    </div>
                    <div className="truncate font-mono text-xs text-ink-3">
                      {model.consumer_meta.official_url}
                    </div>
                  </div>
                  <a
                    href={model.consumer_meta.official_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-500 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    <span>立即体验</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                {(model.hub_resources?.huggingface ||
                  model.hub_resources?.modelscope) && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-violet-200 bg-violet-50/70 px-4 py-2.5 text-xs dark:border-violet-500/25 dark:bg-violet-950/15">
                    <span className="font-semibold text-violet-700 dark:text-violet-300">
                      开源模型资源库:
                    </span>
                    {model.hub_resources.huggingface && (
                      <a
                        href={model.hub_resources.huggingface.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-medium text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:bg-amber-500/20"
                      >
                        <span>🤗 Hugging Face</span>
                        <span className="font-mono text-[10px] text-amber-700/80 dark:text-amber-300/80">
                          ({formatCount(model.hub_resources.huggingface.downloads_30d)} 下载)
                        </span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {model.hub_resources.modelscope && (
                      <a
                        href={model.hub_resources.modelscope.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-violet-300 bg-surface-card px-2.5 py-1 font-medium text-violet-800 transition hover:bg-violet-100 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/25"
                      >
                        <span>🔮 魔搭社区 (国内直连)</span>
                        <span className="font-mono text-[10px] text-violet-700/80 dark:text-violet-300/80">
                          ({formatCount(model.hub_resources.modelscope.downloads)} 下载)
                        </span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* 雷达图 + 基准原始分 */}
              <div className="grid items-center gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <RadarChart
                    size={230}
                    series={[
                      {
                        label: model.name,
                        scores: model.scores.sub_scores,
                        stroke: isDark ? '#b7c47e' : '#55662a',
                        fill: isDark
                          ? 'rgba(183, 196, 126, 0.22)'
                          : 'rgba(85, 102, 42, 0.16)',
                        dotColor: isDark ? '#cdd9a3' : '#55662a',
                      },
                    ]}
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      六维标准化得分 & 原始基准分
                    </span>
                    <span className="text-[10px] text-slate-500">
                      🟢 实时源 / ⚪ 缓存兜底
                    </span>
                  </div>
                  {subRows.map((row) => {
                    const norm = model.scores.sub_scores[row.key];
                    const raw = model.scores.raw_benchmarks?.[row.key];
                    const details = model.scores.benchmark_details || {};
                    const isLiveDim =
                      (row.key === 'arena' && details.arena_elo?.origin === 'live') ||
                      (row.key === 'aa_intelligence' &&
                        (details.aa_intelligence?.origin === 'live' ||
                          details.aa_mmlu_pro?.origin === 'live' ||
                          details.aa_gpqa?.origin === 'live')) ||
                      (row.key === 'reasoning' &&
                        (details.livebench_reasoning?.origin === 'live' ||
                          details.aa_aime?.origin === 'live' ||
                          details.aa_math500?.origin === 'live')) ||
                      (row.key === 'coding' &&
                        (details.swebench_verified?.origin === 'live' ||
                          details.livecodebench_pass1?.origin === 'live' ||
                          details.livebench_coding?.origin === 'live')) ||
                      (row.key === 'chinese' && details.arena_chinese_elo?.origin === 'live') ||
                      (row.key === 'multimodal' && details.arena_vision_elo?.origin === 'live');
                    const displayUnit =
                      raw !== null && raw !== undefined && raw >= 500
                        ? 'Elo'
                        : row.rawUnit;

                    return (
                      <div key={row.key} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-1.5 text-slate-600 dark:text-slate-400">
                            {norm !== null && (
                              <span
                                className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                                  isLiveDim
                                    ? 'bg-emerald-500 dark:bg-emerald-400'
                                    : 'bg-slate-400 dark:bg-slate-600'
                                }`}
                                title={isLiveDim ? '来自公开榜单实时抓取' : '来自本地缓存兜底'}
                              />
                            )}
                            <span className="truncate">{row.label}</span>
                          </span>
                          <span className="shrink-0 whitespace-nowrap font-mono text-slate-800 dark:text-slate-200">
                            {norm !== null ? (
                              <>
                                <strong className="text-cyan-700 dark:text-cyan-300">
                                  {norm.toFixed(1)}
                                </strong>
                                {raw !== null && raw !== undefined && (
                                  <span className="ml-1.5 text-[10px] text-ink-3">
                                    (原 {raw} {displayUnit})
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-ink-3">N/A</span>
                            )}
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-cyan-600 to-emerald-500 dark:from-cyan-500 dark:to-emerald-400"
                            style={{ width: `${norm ?? 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}

                  {/* 细分真实基准芯片 */}
                  {model.scores.benchmark_details && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {model.scores.benchmark_details.swebench_verified?.value !== undefined && (
                        <span className="rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                          SWE-bench: {model.scores.benchmark_details.swebench_verified.value}%
                        </span>
                      )}
                      {model.scores.benchmark_details.livecodebench_pass1?.value !== undefined && (
                        <span className="rounded border border-cyan-300 bg-cyan-50 px-1.5 py-0.5 font-mono text-[10px] text-cyan-800 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300">
                          LiveCodeBench: {model.scores.benchmark_details.livecodebench_pass1.value}%
                        </span>
                      )}
                      {model.scores.benchmark_details.aa_gpqa?.value !== undefined && (
                        <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                          AA GPQA: {model.scores.benchmark_details.aa_gpqa.value}%
                        </span>
                      )}
                      {model.scores.benchmark_details.aa_aime?.value !== undefined && (
                        <span className="rounded border border-rose-300 bg-rose-50 px-1.5 py-0.5 font-mono text-[10px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                          AA AIME: {model.scores.benchmark_details.aa_aime.value}%
                        </span>
                      )}
                      {model.scores.benchmark_details.aa_math500?.value !== undefined && (
                        <span className="rounded border border-fuchsia-300 bg-fuchsia-50 px-1.5 py-0.5 font-mono text-[10px] text-fuchsia-700 dark:border-fuchsia-500/30 dark:bg-fuchsia-500/10 dark:text-fuchsia-300">
                          AA MATH-500: {model.scores.benchmark_details.aa_math500.value}%
                        </span>
                      )}
                      {model.scores.benchmark_details.aa_mmlu_pro?.value !== undefined && (
                        <span className="rounded border border-sky-300 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300">
                          AA MMLU-Pro: {model.scores.benchmark_details.aa_mmlu_pro.value}%
                        </span>
                      )}
                      {model.scores.benchmark_details.livebench_reasoning?.math !== undefined &&
                        model.scores.benchmark_details.livebench_reasoning.math !== null && (
                          <span className="rounded border border-violet-300 bg-violet-50 px-1.5 py-0.5 font-mono text-[10px] text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300">
                            LiveBench Math: {model.scores.benchmark_details.livebench_reasoning.math}
                          </span>
                        )}
                    </div>
                  )}
                </div>
              </div>

              {/* API 工程参数网格 */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-[10px] text-ink-3">
                    上下文窗口
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-ink-1">
                    {model.dev_meta.context_window_k}K
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-[10px] text-ink-3">
                    混合价格 (3:1)
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-amber-700 dark:text-amber-300">
                    {formatPriceCompact(blendedPrice)}
                  </div>
                  <div className="font-mono text-[10px] text-slate-500">
                    入 ${model.dev_meta.api_pricing_usd_per_1m.input} / 出 $
                    {model.dev_meta.api_pricing_usd_per_1m.output}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-[10px] text-ink-3">
                    吞吐速度 TPS
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-sky-700 dark:text-sky-300">
                    {model.dev_meta.speed_tps} tok/s
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-[10px] text-ink-3">
                    首字延迟 TTFT
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-slate-800 dark:text-slate-200">
                    {model.dev_meta.ttft_sec.toFixed(2)} s
                  </div>
                </div>
              </div>

              {/* Hugging Face & 魔搭社区双资源库卡片 */}
              {(model.hub_resources?.huggingface ||
                model.hub_resources?.modelscope) && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {model.hub_resources.huggingface && (
                    <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 dark:border-amber-500/30 dark:bg-amber-950/15">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                          <span>🤗 Hugging Face</span>
                          {model.hub_resources.huggingface.gated && (
                            <span className="rounded bg-amber-200/80 px-1 py-0.5 text-[9px] font-medium text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                              需申请权限
                            </span>
                          )}
                        </div>
                        <a
                          href={model.hub_resources.huggingface.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-900 transition hover:bg-amber-500/35 dark:text-amber-200"
                        >
                          <span>访问仓库</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                      <div className="truncate font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        {model.hub_resources.huggingface.repo_id}
                      </div>
                      <div className="flex items-center gap-3 font-mono text-[10px] text-ink-3">
                        <span>
                          近30天下载:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {formatCount(model.hub_resources.huggingface.downloads_30d)}
                          </strong>
                        </span>
                        <span>
                          Likes:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {formatCount(model.hub_resources.huggingface.likes)}
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-surface-card px-2.5 py-1.5 font-mono text-[10px] text-slate-700 dark:border-transparent dark:bg-slate-950/90 dark:text-slate-300">
                        <code className="truncate">
                          {model.hub_resources.huggingface.download_cmd}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              'hf-cli',
                              model.hub_resources!.huggingface!.download_cmd
                            )
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          {copiedKey === 'hf-cli' ? (
                            <>
                              <Check className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400" />
                              <span>已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-2.5 w-2.5" />
                              <span>复制</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {model.hub_resources.modelscope && (
                    <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/60 p-3.5 dark:border-violet-500/35 dark:bg-violet-950/20">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-violet-800 dark:text-violet-300">
                          <span>🔮 魔搭社区 ModelScope</span>
                          <span className="rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-medium text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            国内直连
                          </span>
                        </div>
                        <a
                          href={model.hub_resources.modelscope.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-900 transition hover:bg-violet-500/35 dark:bg-violet-500/25 dark:text-violet-200 dark:hover:bg-violet-500/40"
                        >
                          <span>访问魔搭</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                      <div className="truncate font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        {model.hub_resources.modelscope.repo_id}
                      </div>
                      <div className="flex items-center gap-3 font-mono text-[10px] text-ink-3">
                        <span>
                          累计下载:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {formatCount(model.hub_resources.modelscope.downloads)}
                          </strong>
                        </span>
                        <span>
                          Stars:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {formatCount(model.hub_resources.modelscope.stars)}
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-surface-card px-2.5 py-1.5 font-mono text-[10px] text-slate-700 dark:border-transparent dark:bg-slate-950/90 dark:text-slate-300">
                        <code className="truncate">
                          {model.hub_resources.modelscope.download_cmd}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              'ms-cli',
                              model.hub_resources!.modelscope!.download_cmd
                            )
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          {copiedKey === 'ms-cli' ? (
                            <>
                              <Check className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400" />
                              <span>已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-2.5 w-2.5" />
                              <span>复制</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 本地部署与蒸馏版本一键复制 */}
              {model.local_deploy.can_run_local ? (
                <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-500/30 dark:bg-emerald-950/20">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      🖥️ 本地部署命令（Q4 量化显存需求:{' '}
                      {model.local_deploy.min_vram_gb_q4}GB）
                    </span>
                    <span className="font-mono text-[10px] text-emerald-700/80 dark:text-emerald-400/80">
                      {model.dev_meta.params_total_b
                        ? `总参 ${model.dev_meta.params_total_b}B`
                        : '开源权重'}
                    </span>
                  </div>

                  {model.local_deploy.ollama_cmd && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-surface-card px-3 py-2 font-mono text-xs text-slate-800 dark:border-transparent dark:bg-slate-950/90 dark:text-slate-200">
                      <code className="truncate">{model.local_deploy.ollama_cmd}</code>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy('ollama', model.local_deploy.ollama_cmd!)
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-100 px-2 py-1 font-sans text-[11px] text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        {copiedKey === 'ollama' ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                            <span>已复制</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>复制</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {model.local_deploy.vllm_cmd && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-surface-card px-3 py-2 font-mono text-xs text-slate-700 dark:border-transparent dark:bg-slate-950/90 dark:text-slate-300">
                      <code className="truncate">{model.local_deploy.vllm_cmd}</code>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy('vllm', model.local_deploy.vllm_cmd!)
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-100 px-2 py-1 font-sans text-[11px] text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        {copiedKey === 'vllm' ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                            <span>已复制</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>复制 vLLM</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {model.local_deploy.distilled_variants.length > 0 && (
                    <div className="pt-1">
                      <div className="mb-1.5 text-[11px] text-ink-3">
                        消费级显卡可跑衍生/蒸馏版本：
                      </div>
                      <div className="space-y-1.5">
                        {model.local_deploy.distilled_variants.map((v) => (
                          <div
                            key={v.name}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-surface-card px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-950/80"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-emerald-800 dark:text-emerald-200">
                                {v.name}
                              </span>
                              <span className="ml-2 font-mono text-[10px] text-ink-3">
                                需 {v.min_vram_gb_q4}G 显存
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopy(v.name, v.ollama_cmd)}
                              className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-100 px-2 py-1 font-mono text-[10px] text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/35"
                            >
                              {copiedKey === v.name ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  <span>已复制</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>{v.ollama_cmd}</span>
                                </>
                              )}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  该模型为闭源商业 API 模型，暂不支持私有化本地部署。
                </div>
              )}
            </div>
          )}
        </div>

        {/* 底部操作条 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/90 px-6 py-3 dark:border-slate-800 dark:bg-slate-950/80">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleAnchor(model)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                isAnchor
                  ? 'border-amber-400 bg-amber-100 text-amber-800 dark:border-amber-400/60 dark:bg-amber-500/20 dark:text-amber-200'
                  : 'border-slate-200 bg-surface-card text-slate-700 hover:border-amber-400 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-amber-500/50 dark:hover:text-amber-200'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>{isAnchor ? '取消 100% 基准线' : '设为 100% 基准线'}</span>
            </button>

            <button
              type="button"
              onClick={() => onTogglePk(model)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                isPkSelected
                  ? 'border-cyan-500 bg-cyan-50 text-cyan-800 dark:border-cyan-400/60 dark:bg-cyan-500/20 dark:text-cyan-200'
                  : 'border-slate-200 bg-surface-card text-slate-700 hover:border-cyan-500 hover:text-cyan-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-cyan-500/50 dark:hover:text-cyan-200'
              }`}
            >
              <Swords className="h-3.5 w-3.5" />
              <span>{isPkSelected ? '移出双模型 PK' : '加入双模型 PK'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-200/90 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-300/80 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
