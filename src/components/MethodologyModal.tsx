import { BookOpen, X } from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { ModelsDataset } from '../types/model';
import { GRADE_THRESHOLDS } from '../utils/ladderLayout';

interface MethodologyModalProps {
  isOpen: boolean;
  dataset: ModelsDataset | null;
  onClose: () => void;
}

export function MethodologyModal({
  isOpen,
  dataset,
  onClose,
}: MethodologyModalProps) {
  const panelRef = useDialogA11y(isOpen, onClose);

  if (!isOpen) return null;

  const sources = dataset?.sources ?? {};
  const hits = dataset?.live_hits ?? {};

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="聚合打分与加权算法说明"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm dark:bg-black/75"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-[24px] border border-line-1 bg-surface-1 shadow-2xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-line-1 bg-surface-1/95 px-6 py-4 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
            <h2 className="text-[15px] font-extrabold text-ink-1">
              公开透明的聚合打分与加权算法
            </h2>
            <span className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink-2">
              {dataset?.scoring_version?.split('-')[0] ?? 'v2.5'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭算法说明"
            className="rounded-lg p-1.5 text-ink-3 transition hover:bg-surface-3 hover:text-ink-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6 text-xs leading-relaxed text-ink-2">
          {/* 1. 三通道锚定归一化 */}
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-ink-1">
              1. 鲁棒混合归一化（v2.5 · 三通道锚定 + 软顶压缩）
            </h3>
            <p>
              每个公开基准先按自身原始量纲独立归一化，再进入复合加权。三条通道分别抵抗
              极端值、尾部失真与量纲漂移，最后按样本量自适应加权：
            </p>
            <div className="space-y-1 rounded-xl border border-line-1 bg-surface-2 px-4 py-3 font-mono text-[11px] text-cyan-800 dark:text-cyan-300">
              <div>σ = max(1.4826·MAD, IQR/1.349)</div>
              <div>L(x) = 25 + 63 · (clip(x, lo, hi) − lo) / (hi − lo)　<span className="opacity-60">绝对标度</span></div>
              <div>Z(x) = 60 + 30 · tanh( (x − median) / (1.55σ) )　<span className="opacity-60">中心 S 曲线</span></div>
              <div>Q(x) = anchor( cdf_midrank(x) )　<span className="opacity-60">经验分位</span></div>
              <div className="font-bold text-emerald-700 dark:text-emerald-300">
                S = softcap( w_L·L + w_Z·Z + w_Q·Q )，knee 84 · ceiling 97
              </div>
            </div>
            <p>
              分位通道把「分数」直接锚定到分级基线：<strong className="text-ink-1">P50 → 60 分、P75 → 68、P90 → 78、P95 → 84、最高 → 88</strong>。
              因此同一个分数在任何维度都代表同样的稀缺度，头部也不会被统计拉伸推到 95 分以上。
              样本越少，分位通道权重越低（n≤8 时关闭），避免小样本把极值当量纲。
            </p>
          </section>

          {/* 2. 分榜独立算法矩阵 */}
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-ink-1">
              2. 分榜独立算法矩阵（权重集中声明 · v2.5）
            </h3>
            <div className="space-y-2 rounded-xl border border-line-1 bg-surface-2 p-4 font-mono text-[11px]">
              <p className="text-indigo-700 dark:text-indigo-300">
                🚀 硬核性能指数 P_perf = 0.85·(0.40·AA + 0.32·推理 + 0.28·编程) + 0.15·几何均值(防偏科)
              </p>
              <p className="text-emerald-700 dark:text-emerald-300">
                🟢 综合战力(选型) = 0.62·性能指数 + 0.18·Arena + 0.12·中文 + 0.08·多模态（缺项最大收缩 18%，纯文本 −1.2）
              </p>
              <p className="text-cyan-800 dark:text-cyan-300">
                ⚡ 综合战力(极客) = 0.80·极客性能指数(36%编程/34%推理/30%AA) + 0.08·Arena + 0.08·速度 + 0.04·上下文
              </p>
              <p className="text-violet-700 dark:text-violet-300">
                🏆 AA 综合榜 / 中美榜 = 100% 纯 Artificial Analysis Intelligence Index 原始分与官方排行
              </p>
              <p className="text-rose-700 dark:text-rose-300">
                ✍️ 中文写作 = 0.75·LMArena中文 + 0.15·Arena流畅度 + 0.10·逻辑严密性
              </p>
              <p className="text-sky-700 dark:text-sky-300">
                👁️ 多模态视觉 = 纯视觉门控(排除纯文本) · 0.78·Vision Elo + 0.12·推理 + 0.10·AA智力
              </p>
              <p className="text-amber-700 dark:text-amber-300">
                💰 API 性价比 = norm( max(性能−48, 1)^1.85 / ln(3:1混合价 + 1.15) × (0.86 + 0.10·速度 + 0.04·上下文) )
              </p>
              <p className="text-teal-700 dark:text-teal-300">
                📄 办公文档 = 0.70·GDPval(人类专家1450→62分) + 0.16·中文 + 0.08·推理 + 0.06·多模态
              </p>
            </div>
            <p>
              <strong className="text-ink-1">三道防虚高护栏：</strong>
              ① 缺失分量按比例向先验收缩（单源最多 18%），不再“缺项白捡权重”；
              ② 合成分不得超过「最强单项 + 1.8 分」，堵死先验收缩带来的凭空拔高；
              ③ 几何短板约束与纯文本完整性折减，防止偏科模型靠单项霸榜。
            </p>
          </section>

          {/* 3. 分级语义 */}
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-ink-1">3. 分级语义（与分位基线联动）</h3>
            <div className="overflow-hidden rounded-xl border border-line-1">
              <table className="w-full text-left">
                <thead className="bg-surface-2 text-ink-3">
                  <tr>
                    <th className="px-3 py-2 font-medium">徽标</th>
                    <th className="px-3 py-2 font-medium">分数线</th>
                    <th className="px-3 py-2 font-medium">对应分位</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-2 bg-surface-1">
                  <tr>
                    <td className="px-3 py-1.5 font-bold text-amber-700 dark:text-amber-300">S+ 旗舰</td>
                    <td className="px-3 py-1.5 font-mono">≥ {GRADE_THRESHOLDS.sPlus}</td>
                    <td className="px-3 py-1.5">前 ~7%（P93）</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-bold text-rose-700 dark:text-rose-300">S 顶尖</td>
                    <td className="px-3 py-1.5 font-mono">≥ {GRADE_THRESHOLDS.s}</td>
                    <td className="px-3 py-1.5">前 ~22%（P78）</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-bold text-violet-700 dark:text-violet-300">A+ 优秀</td>
                    <td className="px-3 py-1.5 font-mono">≥ {GRADE_THRESHOLDS.aPlus}</td>
                    <td className="px-3 py-1.5">中位数以上</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-bold text-sky-700 dark:text-sky-300">A 主流</td>
                    <td className="px-3 py-1.5 font-mono">≥ {GRADE_THRESHOLDS.a}</td>
                    <td className="px-3 py-1.5">前 ~75%（P25）</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-bold text-emerald-700 dark:text-emerald-300">B 甜点</td>
                    <td className="px-3 py-1.5 font-mono">≥ {GRADE_THRESHOLDS.b}</td>
                    <td className="px-3 py-1.5">前 ~95%（P5）</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. 数据源表格 */}
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-ink-1">
              4. 八大公开权威数据源与开源资源库实时状态
            </h3>
            <div className="overflow-hidden rounded-xl border border-line-1">
              <table className="w-full text-left">
                <thead className="bg-surface-2 text-ink-3">
                  <tr>
                    <th className="px-3 py-2">维度 / 资源</th>
                    <th className="px-3 py-2">权威来源</th>
                    <th className="px-3 py-2">本次同步状态</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-2 bg-surface-1">
                  <tr>
                    <td className="px-3 py-2 font-medium text-ink-1">
                      AA 客观智力与数学
                    </td>
                    <td className="px-3 py-2">
                      Artificial Analysis (Index / GPQA / AIME / MATH-500)
                    </td>
                    <td className="px-3 py-2 font-mono text-emerald-600 dark:text-emerald-400">
                      {sources.aa?.status === 'ok'
                        ? `实时 (${hits.aa ?? 0} 命中)`
                        : '缓存兜底'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-medium text-ink-1">
                      综合体感 / 中文 / 视觉
                    </td>
                    <td className="px-3 py-2">LMArena (elo.csv + lmarena-history)</td>
                    <td className="px-3 py-2 font-mono text-emerald-600 dark:text-emerald-400">
                      {sources.lmarena?.status === 'ok'
                        ? `实时 (${hits.arena ?? 0} 命中)`
                        : '缓存兜底'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-medium text-ink-1">
                      逻辑与抗污染推理
                    </td>
                    <td className="px-3 py-2">
                      LiveBench (绝对锚点标定) + AA Math/GPQA
                    </td>
                    <td className="px-3 py-2 font-mono text-emerald-600 dark:text-emerald-400">
                      {sources.livebench?.status === 'ok'
                        ? `实时 (${hits.livebench ?? 0} 命中)`
                        : '缓存兜底'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-medium text-ink-1">
                      编程能力 (38/24/24/14)
                    </td>
                    <td className="px-3 py-2">
                      SWE-bench Verified + LiveCodeBench + LiveBench + AA SciCode
                    </td>
                    <td className="px-3 py-2 font-mono text-emerald-600 dark:text-emerald-400">
                      {sources.swebench?.status === 'ok' ||
                      sources.livecodebench?.status === 'ok'
                        ? `实时 (SWE ${hits.swebench ?? 0} / LCB ${hits.livecodebench ?? 0})`
                        : '缓存兜底'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-medium text-ink-1">
                      办公文档能力
                    </td>
                    <td className="px-3 py-2">
                      Command Code 模型榜单（GDPval / Intelligence index / Terminal-Bench）
                    </td>
                    <td className="px-3 py-2 font-mono text-emerald-600 dark:text-emerald-400">
                      {sources.commandcode?.status === 'ok'
                        ? `实时 (${sources.commandcode?.records ?? 0} 个模型)`
                        : '缓存兜底'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-medium text-ink-1">
                      价格与上下文
                    </td>
                    <td className="px-3 py-2">
                      OpenRouter Public Models API (+ AA 速度遥测)
                    </td>
                    <td className="px-3 py-2 font-mono text-emerald-600 dark:text-emerald-400">
                      {sources.openrouter?.status === 'ok'
                        ? `实时 (${hits.openrouter ?? 0} 命中)`
                        : '缓存兜底'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-medium text-ink-1">
                      🤗 全球开源权重库
                    </td>
                    <td className="px-3 py-2">
                      Hugging Face Hub API (30日下载 / Likes / CLI)
                    </td>
                    <td className="px-3 py-2 font-mono text-emerald-600 dark:text-emerald-400">
                      {sources.huggingface?.status === 'ok'
                        ? `实时 (${hits.huggingface ?? 0} 仓库)`
                        : '缓存兜底'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-medium text-ink-1">
                      🔮 国内开源镜像库
                    </td>
                    <td className="px-3 py-2">
                      魔搭社区 ModelScope API (国内直连下载 / Stars)
                    </td>
                    <td className="px-3 py-2 font-mono text-emerald-600 dark:text-emerald-400">
                      {sources.modelscope?.status === 'ok'
                        ? `实时 (${hits.modelscope ?? 0} 仓库)`
                        : '缓存兜底'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 5. 审核与流程 */}
          <section className="space-y-1.5">
            <h3 className="text-sm font-bold text-ink-1">5. 每次同步的自动审核与发布流程</h3>
            <p>
              • <strong className="text-ink-1">分布审核</strong>：综合战力、性能指数、六个维度与性价比共 9 条系列，
              逐条核对「中位数 / P90 / 最高分 / ≥90 款数」是否落在声明的基线区间，结果写入
              <code className="mx-1 rounded bg-surface-2 px-1 text-ink-1">data/sync_report.md</code>。
            </p>
            <p>
              • <strong className="text-ink-1">稳健性审核</strong>：把每个分量的权重扰动 ±10% 重算，
              要求 Top10 重合度 ≥ 90%，防止排名依赖细微的权重取舍。
            </p>
            <p>
              • <strong className="text-ink-1">防重叠排版</strong>：每列自上而下贪心推挤（
              <code className="rounded bg-surface-2 px-1 text-ink-1">y[i] = max(ideal_y[i], y[i-1] + H)</code>
              ），保留左侧精准刻度引导线；发布超过 365 天自动归档折叠。
            </p>
            <p className="text-ink-3">
              完整的基线表、审核清单与发布流程见仓库
              <code className="mx-1 rounded bg-surface-2 px-1">docs/评分基线与审核流程.md</code>。
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
