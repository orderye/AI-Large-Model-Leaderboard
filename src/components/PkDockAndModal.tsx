import { ArrowRightLeft, Swords, Trash2, X } from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { ThemeMode } from '../hooks/useTheme';
import type { LLMModel } from '../types/model';
import { formatPriceCompact, getBlendedPrice } from '../utils/ladderLayout';
import { RadarChart } from './RadarChart';

interface PkDockAndModalProps {
  theme: ThemeMode;
  pkModels: LLMModel[];
  isModalOpen: boolean;
  onOpenModal: () => void;
  onCloseModal: () => void;
  onRemoveModel: (modelId: string) => void;
  onClearAll: () => void;
}

export function PkDockAndModal({
  theme,
  pkModels,
  isModalOpen,
  onOpenModal,
  onCloseModal,
  onRemoveModel,
  onClearAll,
}: PkDockAndModalProps) {
  const panelRef = useDialogA11y(isModalOpen && pkModels.length >= 2, onCloseModal);

  if (pkModels.length === 0) return null;

  const isDark = theme === 'dark';
  const modelA = pkModels[0];
  const modelB = pkModels[1] ?? null;

  const priceA = getBlendedPrice(modelA);
  const priceB = modelB ? getBlendedPrice(modelB) : 0;

  const compareRows = modelB
    ? [
        {
          label: '大众综合分',
          a: modelA.scores.public_overall,
          b: modelB.scores.public_overall,
        },
        {
          label: '极客工程分',
          a: modelA.scores.dev_overall,
          b: modelB.scores.dev_overall,
        },
        {
          label: '性价比分',
          a: modelA.scores.value_score,
          b: modelB.scores.value_score,
        },
        {
          label: '综合体感 (LMArena)',
          a: modelA.scores.sub_scores.arena,
          b: modelB.scores.sub_scores.arena,
        },
        {
          label: 'AA 智力指数',
          a: modelA.scores.sub_scores.aa_intelligence,
          b: modelB.scores.sub_scores.aa_intelligence,
        },
        {
          label: '逻辑推理',
          a: modelA.scores.sub_scores.reasoning,
          b: modelB.scores.sub_scores.reasoning,
        },
        {
          label: '编程开发',
          a: modelA.scores.sub_scores.coding,
          b: modelB.scores.sub_scores.coding,
        },
        {
          label: '中文能力',
          a: modelA.scores.sub_scores.chinese,
          b: modelB.scores.sub_scores.chinese,
        },
        {
          label: '多模态视觉',
          a: modelA.scores.sub_scores.multimodal,
          b: modelB.scores.sub_scores.multimodal,
        },
        {
          label: '办公文档',
          a: modelA.scores.sub_scores.office,
          b: modelB.scores.sub_scores.office,
        },
      ]
    : [];

  return (
    <>
      {/* 底部悬浮 PK 栏 */}
      <div className="animate-slide-up fixed inset-x-0 bottom-4 z-40 mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl border border-cyan-500/40 bg-surface-1/95 px-4 py-3 shadow-2xl shadow-slate-900/15 backdrop-blur-xl dark:shadow-black/70">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300">
            <Swords className="h-4 w-4" />
          </div>

          <div className="flex min-w-0 flex-1 items-center gap-2">
            {/* Slot A */}
            <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-cyan-400/60 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-900 dark:border-cyan-500/40 dark:bg-cyan-500/10 dark:text-cyan-200">
              <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400">
                A
              </span>
              <span className="truncate">{modelA.name}</span>
              <button
                type="button"
                onClick={() => onRemoveModel(modelA.id)}
                className="text-cyan-600/70 hover:text-slate-900 dark:text-cyan-300/70 dark:hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>

            <span className="font-mono text-xs font-bold text-ink-3">
              VS
            </span>

            {/* Slot B */}
            {modelB ? (
              <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/10 dark:text-amber-200">
                <span className="font-mono text-[10px] text-amber-600 dark:text-amber-400">
                  B
                </span>
                <span className="truncate">{modelB.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveModel(modelB.id)}
                  className="text-amber-600/70 hover:text-slate-900 dark:text-amber-300/70 dark:hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <span className="rounded-lg border border-dashed border-slate-300 px-2.5 py-1 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                请再勾选 1 款模型...
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onClearAll}
            title="清空 PK 栏"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800 dark:hover:text-rose-300"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!modelB}
            onClick={onOpenModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-lg shadow-cyan-600/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 dark:from-cyan-400 dark:to-emerald-400 dark:text-slate-950 dark:shadow-cyan-500/20"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            <span>开始 PK</span>
          </button>
        </div>
      </div>

      {/* 双模型深度 PK 对比弹窗 */}
      {isModalOpen && modelB && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="双模型深度 PK 对比"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm dark:bg-black/80"
          onClick={onCloseModal}
        >
          <div
            ref={panelRef}
            tabIndex={-1}
            className="animate-dialog-in max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[24px] border border-line-1 bg-surface-1 shadow-2xl outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line-1 bg-surface-1/95 px-6 py-4 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <Swords className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                <h2 className="text-base font-extrabold text-slate-900 sm:text-lg dark:text-white">
                  <span className="text-cyan-700 dark:text-cyan-300">
                    {modelA.name}
                  </span>
                  <span className="mx-2 font-mono text-sm text-ink-3">
                    VS
                  </span>
                  <span className="text-amber-600 dark:text-amber-300">
                    {modelB.name}
                  </span>
                </h2>
              </div>
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="关闭 PK 对比"
                className="rounded-lg p-1.5 text-ink-3 hover:bg-surface-3 hover:text-ink-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-6 p-6">
              {/* 上半区：六维叠加雷达图 + 核心经济与速度差 */}
              <div className="grid items-center gap-6 md:grid-cols-2">
                <div className="rounded-xl border border-line-1 bg-surface-2 p-4">
                  <RadarChart
                    size={250}
                    series={[
                      {
                        label: modelA.name,
                        scores: modelA.scores.sub_scores,
                        stroke: isDark ? '#b7c47e' : '#55662a',
                        fill: isDark
                          ? 'rgba(183, 196, 126, 0.22)'
                          : 'rgba(85, 102, 42, 0.16)',
                        dotColor: isDark ? '#b7c47e' : '#55662a',
                      },
                      {
                        label: modelB.name,
                        scores: modelB.scores.sub_scores,
                        stroke: isDark ? '#e08a63' : '#a84a26',
                        fill: isDark
                          ? 'rgba(224, 138, 99, 0.20)'
                          : 'rgba(168, 74, 38, 0.16)',
                        dotColor: isDark ? '#e08a63' : '#a84a26',
                      },
                    ]}
                  />
                </div>

                {/* 工程与价格硬核对比 */}
                <div className="space-y-3">
                  {/* API 价格对比 */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                    <div className="flex items-center justify-between text-xs text-ink-3">
                      <span>API 百万 Token 混合价 (3:1)</span>
                      {priceA > 0 && priceB > 0 && priceA !== priceB && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          {priceA < priceB
                            ? `${modelA.name} 便宜 ${(priceB / priceA).toFixed(1)}x`
                            : `${modelB.name} 便宜 ${(priceA / priceB).toFixed(1)}x`}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-sm">
                      <div className="rounded-lg border border-cyan-300/70 bg-cyan-50 px-3 py-2 text-cyan-900 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-200">
                        <div className="text-[10px] text-cyan-700/80 dark:text-cyan-400/80">
                          {modelA.name}
                        </div>
                        <div className="font-bold">
                          {formatPriceCompact(priceA)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-amber-300/70 bg-amber-50 px-3 py-2 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200">
                        <div className="text-[10px] text-amber-700/80 dark:text-amber-400/80">
                          {modelB.name}
                        </div>
                        <div className="font-bold">
                          {formatPriceCompact(priceB)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 输出速度 TPS 对比 */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                    <div className="flex items-center justify-between text-xs text-ink-3">
                      <span>输出速度 TPS & 首字延迟 TTFT</span>
                      <span className="font-mono text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                        {modelA.dev_meta.speed_tps >= modelB.dev_meta.speed_tps
                          ? `${modelA.name} 更快`
                          : `${modelB.name} 更快`}
                      </span>
                    </div>
                    <div className="mt-2.5 space-y-2">
                      {[
                        {
                          m: modelA,
                          bar: 'bg-cyan-600 dark:bg-cyan-400',
                          txt: 'text-cyan-700 dark:text-cyan-300',
                        },
                        {
                          m: modelB,
                          bar: 'bg-amber-500 dark:bg-amber-400',
                          txt: 'text-amber-700 dark:text-amber-300',
                        },
                      ].map(({ m, bar, txt }) => {
                        const maxTps = Math.max(
                          modelA.dev_meta.speed_tps,
                          modelB.dev_meta.speed_tps,
                          1
                        );
                        return (
                          <div key={m.id} className="space-y-1">
                            <div className="flex justify-between font-mono text-[11px]">
                              <span className={`font-semibold ${txt}`}>
                                {m.name}
                              </span>
                              <span className="text-ink-2">
                                {m.dev_meta.speed_tps} tok/s · TTFT{' '}
                                {m.dev_meta.ttft_sec.toFixed(2)}s
                              </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                              <div
                                className={`h-full rounded-full ${bar}`}
                                style={{
                                  width: `${(m.dev_meta.speed_tps / maxTps) * 100}%`,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 上下文 & 开源本地能力 */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="text-[10px] text-ink-3">
                        上下文窗口
                      </div>
                      <div className="mt-1 font-mono text-ink-1">
                        <span className="font-bold text-cyan-700 dark:text-cyan-300">
                          {modelA.dev_meta.context_window_k}K
                        </span>{' '}
                        vs{' '}
                        <span className="font-bold text-amber-600 dark:text-amber-300">
                          {modelB.dev_meta.context_window_k}K
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="text-[10px] text-ink-3">
                        本地部署 Q4 显存
                      </div>
                      <div className="mt-1 font-mono text-ink-1">
                        <span className="font-bold text-cyan-700 dark:text-cyan-300">
                          {modelA.local_deploy.can_run_local
                            ? `${modelA.local_deploy.min_vram_gb_q4}G`
                            : '闭源'}
                        </span>{' '}
                        vs{' '}
                        <span className="font-bold text-amber-600 dark:text-amber-300">
                          {modelB.local_deploy.can_run_local
                            ? `${modelB.local_deploy.min_vram_gb_q4}G`
                            : '闭源'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 开源权重资源库对比 */}
                  {(modelA.hub_resources?.huggingface ||
                    modelA.hub_resources?.modelscope ||
                    modelB.hub_resources?.huggingface ||
                    modelB.hub_resources?.modelscope) && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="text-[10px] text-ink-3">
                        开源权重资源库 (Hugging Face / 魔搭社区)
                      </div>
                      <div className="mt-1.5 grid grid-cols-2 gap-2 text-[11px]">
                        {[
                          { m: modelA, cls: 'text-cyan-700 dark:text-cyan-300' },
                          { m: modelB, cls: 'text-amber-600 dark:text-amber-300' },
                        ].map(({ m, cls }) => (
                          <div key={m.id} className="space-y-1">
                            <div className={`truncate font-semibold ${cls}`}>
                              {m.name}
                            </div>
                            {m.hub_resources?.huggingface ||
                            m.hub_resources?.modelscope ? (
                              <div className="flex flex-wrap gap-1">
                                {m.hub_resources.huggingface && (
                                  <a
                                    href={m.hub_resources.huggingface.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-800 hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:bg-amber-500/20"
                                  >
                                    🤗 HF
                                  </a>
                                )}
                                {m.hub_resources.modelscope && (
                                  <a
                                    href={m.hub_resources.modelscope.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="rounded border border-violet-300 bg-violet-50 px-1.5 py-0.5 text-[10px] text-violet-800 hover:bg-violet-100 dark:border-violet-500/35 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/25"
                                  >
                                    🔮 魔搭
                                  </a>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] text-ink-3">
                                闭源商业模型
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 下半区：逐项得分对比表 */}
              <div className="overflow-hidden rounded-xl border border-line-1">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2 text-ink-3">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">评测维度</th>
                      <th className="px-4 py-2.5 text-right font-semibold text-cyan-700 dark:text-cyan-300">
                        {modelA.name}
                      </th>
                      <th className="px-4 py-2.5 text-center font-medium">差值</th>
                      <th className="px-4 py-2.5 text-left font-semibold text-amber-600 dark:text-amber-300">
                        {modelB.name}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-2 bg-surface-1">
                    {compareRows.map((row) => {
                      const diff =
                        row.a !== null && row.b !== null
                          ? Math.round((row.a - row.b) * 10) / 10
                          : null;
                      return (
                        <tr
                          key={row.label}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/35"
                        >
                          <td className="px-4 py-2 text-slate-700 dark:text-slate-300">
                            {row.label}
                          </td>
                          <td
                            className={`px-4 py-2 text-right font-mono font-bold ${
                              diff !== null && diff > 0
                                ? 'text-cyan-700 dark:text-cyan-300'
                                : 'text-ink-2'
                            }`}
                          >
                            {row.a !== null ? row.a.toFixed(1) : 'N/A'}
                          </td>
                          <td className="px-4 py-2 text-center font-mono text-[11px]">
                            {diff === null ? (
                              <span className="text-slate-400 dark:text-slate-600">
                                -
                              </span>
                            ) : diff === 0 ? (
                              <span className="text-ink-3">
                                平手
                              </span>
                            ) : diff > 0 ? (
                              <span className="rounded bg-cyan-100 px-1.5 py-0.5 text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-300">
                                A +{diff.toFixed(1)}
                              </span>
                            ) : (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                                B +{Math.abs(diff).toFixed(1)}
                              </span>
                            )}
                          </td>
                          <td
                            className={`px-4 py-2 text-left font-mono font-bold ${
                              diff !== null && diff < 0
                                ? 'text-amber-600 dark:text-amber-300'
                                : 'text-ink-2'
                            }`}
                          >
                            {row.b !== null ? row.b.toFixed(1) : 'N/A'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
