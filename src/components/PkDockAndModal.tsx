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
      <div className="animate-slide-up fixed inset-x-0 bottom-4 z-40 mx-auto flex max-w-2xl items-center justify-between gap-3 glass rounded-lg border border-line-1 px-4 py-3 shadow-lg">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent-soft text-ink-1">
            <Swords className="h-4 w-4" />
          </div>

          <div className="flex min-w-0 flex-1 items-center gap-2">
            {/* Slot A */}
            <div className="flex min-w-0 items-center gap-1.5 rounded-md border border-ink-1/40 bg-surface-card px-2.5 py-1 text-xs font-semibold text-ink-1">
              <span className="font-mono text-xs text-ink-3">
                A
              </span>
              <span className="truncate">{modelA.name}</span>
              <button
                type="button"
                onClick={() => onRemoveModel(modelA.id)}
                className="text-ink-4 hover:text-ink-1"
              >
                <X className="h-3 w-3" />
              </button>
            </div>

            <span className="font-mono text-xs font-semibold text-ink-3">
              VS
            </span>

            {/* Slot B */}
            {modelB ? (
              <div className="flex min-w-0 items-center gap-1.5 rounded-md border border-line-strong bg-surface-3 px-2.5 py-1 text-xs font-semibold text-ink-2">
                <span className="font-mono text-xs text-ink-4">
                  B
                </span>
                <span className="truncate">{modelB.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveModel(modelB.id)}
                  className="text-ink-4 hover:text-ink-1"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <span className="rounded-md border border-dashed border-line-control px-2.5 py-1 text-xs text-ink-3">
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
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800 dark:hover:text-rose-300"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!modelB}
            onClick={onOpenModal}
            className="pressable inline-flex h-9 items-center gap-1.5 rounded-md bg-ink-1 px-4 text-xs font-semibold text-surface-1 shadow-xs transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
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
            className="animate-dialog-in max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-line-1 bg-surface-1 shadow-lg outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line-1 bg-surface-1/95 px-6 py-4 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <Swords className="h-5 w-5 text-ink-2" />
                <h2 className="text-base font-semibold text-slate-900 sm:text-lg dark:text-white">
                  <span className="text-ink-1">
                    {modelA.name}
                  </span>
                  <span className="mx-2 font-mono text-sm text-ink-3">
                    VS
                  </span>
                  <span className="text-ink-3">
                    {modelB.name}
                  </span>
                </h2>
              </div>
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="关闭 PK 对比"
                className="rounded-md p-1.5 text-ink-3 hover:bg-surface-3 hover:text-ink-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-6 p-6">
              {/* 上半区：六维叠加雷达图 + 核心经济与速度差 */}
              <div className="grid items-center gap-6 md:grid-cols-2">
                <div className="rounded-md border border-line-1 bg-surface-2 p-4">
                  <RadarChart
                    size={250}
                    series={[
                      {
                        label: modelA.name,
                        scores: modelA.scores.sub_scores,
                        stroke: isDark ? '#eeeeec' : '#1a1a17',
                        fill: isDark
                          ? 'rgba(238, 238, 236, 0.1)'
                          : 'rgba(26, 26, 23, 0.08)',
                        dotColor: isDark ? '#eeeeec' : '#1a1a17',
                      },
                      {
                        label: modelB.name,
                        scores: modelB.scores.sub_scores,
                        stroke: isDark ? '#a1a09a' : '#706f6c',
                        dashed: true,
                        fill: isDark
                          ? 'rgba(161, 160, 154, 0.08)'
                          : 'rgba(112, 111, 108, 0.07)',
                        dotColor: isDark ? '#a1a09a' : '#706f6c',
                      },
                    ]}
                  />
                </div>

                {/* 工程与价格硬核对比 */}
                <div className="space-y-3">
                  {/* API 价格对比 */}
                  <div className="rounded-md border border-line-1 bg-surface-2 p-3.5">
                    <div className="flex items-center justify-between text-xs text-ink-3">
                      <span>API 百万 Token 混合价 (3:1)</span>
                      {priceA > 0 && priceB > 0 && priceA !== priceB && (
                        <span className="rounded-sm bg-emerald-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          {priceA < priceB
                            ? `${modelA.name} 便宜 ${(priceB / priceA).toFixed(1)}x`
                            : `${modelB.name} 便宜 ${(priceA / priceB).toFixed(1)}x`}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-sm">
                      <div className="rounded-md border border-ink-1/30 bg-surface-card px-3 py-2 text-ink-1">
                        <div className="text-xs text-ink-3">
                          {modelA.name}
                        </div>
                        <div className="font-semibold">
                          {formatPriceCompact(priceA)}
                        </div>
                      </div>
                      <div className="rounded-md border border-line-1 bg-surface-3 px-3 py-2 text-ink-2">
                        <div className="text-xs text-ink-3">
                          {modelB.name}
                        </div>
                        <div className="font-semibold">
                          {formatPriceCompact(priceB)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 输出速度 TPS 对比 */}
                  <div className="rounded-md border border-line-1 bg-surface-2 p-3.5">
                    <div className="flex items-center justify-between text-xs text-ink-3">
                      <span>输出速度 TPS & 首字延迟 TTFT</span>
                      <span className="font-mono text-xs font-semibold text-ink-2">
                        {modelA.dev_meta.speed_tps >= modelB.dev_meta.speed_tps
                          ? `${modelA.name} 更快`
                          : `${modelB.name} 更快`}
                      </span>
                    </div>
                    <div className="mt-2.5 space-y-2">
                      {[
                        {
                          m: modelA,
                          bar: 'bg-ink-1',
                          txt: 'text-ink-1',
                        },
                        {
                          m: modelB,
                          bar: 'bg-slate-400',
                          txt: 'text-ink-3',
                        },
                      ].map(({ m, bar, txt }) => {
                        const maxTps = Math.max(
                          modelA.dev_meta.speed_tps,
                          modelB.dev_meta.speed_tps,
                          1
                        );
                        return (
                          <div key={m.id} className="space-y-1">
                            <div className="flex justify-between font-mono text-xs">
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
                    <div className="rounded-md border border-line-1 bg-surface-2 p-3">
                      <div className="text-xs text-ink-3">
                        上下文窗口
                      </div>
                      <div className="mt-1 font-mono text-ink-1">
                        <span className="font-semibold text-ink-1">
                          {modelA.dev_meta.context_window_k}K
                        </span>{' '}
                        vs{' '}
                        <span className="font-semibold text-ink-3">
                          {modelB.dev_meta.context_window_k}K
                        </span>
                      </div>
                    </div>
                    <div className="rounded-md border border-line-1 bg-surface-2 p-3">
                      <div className="text-xs text-ink-3">
                        本地部署 Q4 显存
                      </div>
                      <div className="mt-1 font-mono text-ink-1">
                        <span className="font-semibold text-ink-1">
                          {modelA.local_deploy.can_run_local
                            ? `${modelA.local_deploy.min_vram_gb_q4}G`
                            : '闭源'}
                        </span>{' '}
                        vs{' '}
                        <span className="font-semibold text-ink-3">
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
                    <div className="rounded-md border border-slate-200 bg-slate-50/75 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                      <div className="text-xs text-ink-3">
                        开源权重资源库 (Hugging Face / 魔搭社区)
                      </div>
                      <div className="mt-1.5 grid grid-cols-2 gap-2 text-xs">
                        {[
                          { m: modelA, cls: 'text-ink-1' },
                          { m: modelB, cls: 'text-ink-3' },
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
                                    className="rounded-sm border border-line-1 bg-surface-card px-1.5 py-0.5 text-xs text-ink-2 hover:bg-hover-soft"
                                  >
                                    🤗 HF
                                  </a>
                                )}
                                {m.hub_resources.modelscope && (
                                  <a
                                    href={m.hub_resources.modelscope.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="rounded-sm border border-line-1 bg-surface-card px-1.5 py-0.5 text-xs text-ink-2 hover:bg-hover-soft"
                                  >
                                    🔮 魔搭
                                  </a>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-ink-3">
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
              <div className="overflow-hidden rounded-md border border-line-1">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2 text-ink-3">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">评测维度</th>
                      <th className="px-4 py-2.5 text-right font-semibold text-ink-1">
                        {modelA.name}
                      </th>
                      <th className="px-4 py-2.5 text-center font-medium">差值</th>
                      <th className="px-4 py-2.5 text-left font-semibold text-ink-3">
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
                            className={`px-4 py-2 text-right font-mono font-semibold ${
                              diff !== null && diff > 0
                                ? 'text-ink-1'
                                : 'text-ink-2'
                            }`}
                          >
                            {row.a !== null ? row.a.toFixed(1) : 'N/A'}
                          </td>
                          <td className="px-4 py-2 text-center font-mono text-xs">
                            {diff === null ? (
                              <span className="text-slate-400 dark:text-slate-600">
                                -
                              </span>
                            ) : diff === 0 ? (
                              <span className="text-ink-3">
                                平手
                              </span>
                            ) : diff > 0 ? (
                              <span className="rounded-sm bg-ink-1 px-1.5 py-0.5 font-medium text-surface-1">
                                A +{diff.toFixed(1)}
                              </span>
                            ) : (
                              <span className="rounded-sm bg-surface-4 px-1.5 py-0.5 font-medium text-ink-2">
                                B +{Math.abs(diff).toFixed(1)}
                              </span>
                            )}
                          </td>
                          <td
                            className={`px-4 py-2 text-left font-mono font-semibold ${
                              diff !== null && diff < 0
                                ? 'text-ink-3'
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
