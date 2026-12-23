import { toPng } from 'html-to-image';
import { AlertTriangle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AaRankingTable } from './components/AaRankingTable';
import { FilterToolbar } from './components/FilterToolbar';
import { HeaderBar } from './components/HeaderBar';
import { LadderBoard } from './components/LadderBoard';
import { MethodologyModal } from './components/MethodologyModal';
import { ModelDetailModal } from './components/ModelDetailModal';
import { OverviewBar } from './components/OverviewBar';
import { ToastHost } from './components/ToastHost';
import { PkDockAndModal } from './components/PkDockAndModal';
import { useModelsData } from './hooks/useModelsData';
import { useTheme } from './hooks/useTheme';
import type {
  AudienceMode,
  DimensionKey,
  LLMModel,
  ViewLayout,
} from './types/model';
import { computeLadderLayout, getActiveScore } from './utils/ladderLayout';
import { applySeo } from './utils/seo';
import { showToast } from './utils/toast';
import { parseUrlState, serializeUrlState } from './utils/urlState';
import { matchModelVram } from './utils/vramFilter';

export default function App() {
  const { dataset, loading, error } = useModelsData();
  const { theme, toggleTheme } = useTheme();

  const initialUrl = useMemo(() => parseUrlState(), []);

  const [viewLayout, setViewLayout] = useState<ViewLayout>(initialUrl.view);
  const [mode, setMode] = useState<AudienceMode>(initialUrl.mode);
  const [dimension, setDimension] = useState<DimensionKey>(initialUrl.dimension);
  const [selectedVramGb, setSelectedVramGb] = useState<number | null>(initialUrl.vram);
  const [searchQuery, setSearchQuery] = useState(initialUrl.query);
  const [showArchived, setShowArchived] = useState(initialUrl.archived);
  const [lang] = useState<string | null>(initialUrl.lang);

  const [anchorModelId, setAnchorModelId] = useState<string | null>(null);
  const [pkIds, setPkIds] = useState<string[]>([]);
  const [isPkModalOpen, setIsPkModalOpen] = useState(false);
  const [detailModelId, setDetailModelId] = useState<string | null>(initialUrl.modelId);
  const [isMethodologyOpen, setIsMethodologyOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const exportRef = useRef<HTMLDivElement | null>(null);

  const allModels = dataset?.models ?? [];
  const archivedCount = useMemo(
    () => allModels.filter((m) => m.is_archived).length,
    [allModels]
  );

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return allModels.filter((m) => {
      if (!showArchived && m.is_archived) return false;

      if (q) {
        const haystack = [
          m.name,
          m.provider,
          ...m.badges,
          ...m.consumer_meta.best_for,
          m.consumer_meta.one_liner,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [allModels, showArchived, searchQuery]);

  const layout = useMemo(
    () => computeLadderLayout(filteredModels, dimension, mode),
    [filteredModels, dimension, mode]
  );

  const vramMatchedCount = useMemo(() => {
    if (selectedVramGb === null) return 0;
    return filteredModels.filter((m) => {
      const res = matchModelVram(m, selectedVramGb);
      return res.status === 'direct' || res.status === 'distilled';
    }).length;
  }, [filteredModels, selectedVramGb]);

  // 顶部概览榜首：按当前视角综合分取在册第一（动态数据，不写死）
  const topModel = useMemo(() => {
    let best: LLMModel | null = null;
    let bestScore = -Infinity;
    for (const m of allModels) {
      if (m.is_archived) continue;
      const score = getActiveScore(m, 'overall', mode);
      if (score !== null && score > bestScore) {
        best = m;
        bestScore = score;
      }
    }
    return best ? { model: best, score: bestScore } : null;
  }, [allModels, mode]);

  const anchorModel = useMemo(
    () => allModels.find((m) => m.id === anchorModelId) ?? null,
    [allModels, anchorModelId]
  );

  const anchorScore = useMemo(() => {
    if (!anchorModel) return null;
    return getActiveScore(anchorModel, dimension, mode);
  }, [anchorModel, dimension, mode]);

  const pkModels = useMemo(
    () =>
      pkIds
        .map((id) => allModels.find((m) => m.id === id))
        .filter((m): m is LLMModel => Boolean(m)),
    [pkIds, allModels]
  );

  const detailModel = useMemo(
    () =>
      detailModelId
        ? (allModels.find((m) => m.id === detailModelId) ?? null)
        : null,
    [detailModelId, allModels]
  );

  const handleSelectDetail = (model: LLMModel | null) => {
    setDetailModelId(model?.id ?? null);
  };

  // URL ↔ state 同步：视图/维度/模式/模型详情等可深链接；搜索词防抖写入，历史防污染
  useEffect(() => {
    const t = window.setTimeout(() => {
      const next = serializeUrlState({
        view: viewLayout,
        mode,
        dimension,
        modelId: detailModelId,
        query: searchQuery,
        vram: selectedVramGb,
        archived: showArchived,
        lang,
      });
      const current = window.location.pathname + window.location.search;
      if (next !== current) {
        window.history.replaceState(null, '', next);
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [
    viewLayout,
    mode,
    dimension,
    detailModelId,
    searchQuery,
    selectedVramGb,
    showArchived,
    lang,
  ]);

  // 浏览器前进/后退时从 URL 恢复状态
  useEffect(() => {
    const onPop = () => {
      const s = parseUrlState();
      setViewLayout(s.view);
      setMode(s.mode);
      setDimension(s.dimension);
      setDetailModelId(s.modelId);
      setSelectedVramGb(s.vram);
      setSearchQuery(s.query);
      setShowArchived(s.archived);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // 动态标题与 canonical：视图/维度/模型详情切换时同步文档元信息
  useEffect(() => {
    applySeo({ view: viewLayout, mode, dimension, detailModel, lang });
  }, [viewLayout, mode, dimension, detailModel, lang]);

  const handleToggleAnchor = (model: LLMModel) => {
    setAnchorModelId((prev) => (prev === model.id ? null : model.id));
  };

  const handleTogglePk = (model: LLMModel) => {
    setPkIds((prev) => {
      if (prev.includes(model.id)) {
        return prev.filter((id) => id !== model.id);
      }
      if (prev.length >= 2) {
        return [prev[1], model.id];
      }
      return [...prev, model.id];
    });
  };

  const handleExportImage = async () => {
    if (!exportRef.current || isExporting) return;
    setIsExporting(true);
    try {
      const dataUrl = await toPng(exportRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: theme === 'dark' ? '#161a11' : '#f3efe4',
      });
      const link = document.createElement('a');
      const exportTag = viewLayout === 'ladder' ? dimension : viewLayout;
      link.download = `llm-ladder-2026-${exportTag}-${mode}-${theme}-${dataset?.updated_date ?? 'latest'}.png`;
      link.href = dataUrl;
      link.click();
      showToast('长图已生成，正在下载');
    } catch (err) {
      console.error('导出高清长图失败:', err);
      alert('导出高清长图失败，请稍后重试或使用浏览器截图。');
    } finally {
      setIsExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen" role="status" aria-label="正在加载天梯榜数据">
        {/* 顶栏骨架 */}
        <div className="border-b border-line-1 bg-surface-2/85">
          <div className="mx-auto max-w-[1440px] px-4 py-2 sm:px-8 sm:py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-2">
                <div className="skeleton h-4 w-40 rounded-sm" />
                <div className="skeleton h-3 w-56 rounded-sm" />
              </div>
              <div className="skeleton h-8 w-64 rounded-md" />
              <div className="skeleton h-8 w-44 rounded-md" />
            </div>
            <div className="mt-3 flex gap-2 overflow-hidden">
              {Array.from({ length: 7 }).map((_, i) => (
                <div
                  key={i}
                  className="skeleton h-7 w-20 shrink-0 rounded-full"
                  style={{ animationDelay: `${i * 70}ms` }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* 天梯画布骨架 */}
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-8">
          <div className="rounded-xl border border-line-1 bg-surface-1 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="skeleton h-6 w-56 rounded-sm" />
              <div className="skeleton h-4 w-28 rounded-sm" />
            </div>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, c) => (
                <div key={c} className="space-y-3">
                  <div className="skeleton h-5 w-24 rounded-sm" />
                  {Array.from({ length: c === 0 ? 5 : 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="skeleton h-[84px] rounded-md"
                      style={{ animationDelay: `${(c * 4 + i) * 50}ms` }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !dataset) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertTriangle className="h-10 w-10 text-amber-500 dark:text-amber-400" />
        <h1 className="text-lg font-semibold text-ink-1">
          数据加载失败
        </h1>
        <p className="max-w-md text-sm text-ink-3">
          {error ?? '未能读取 /data/models.json，请先运行 npm run sync:data 生成数据。'}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <HeaderBar
        theme={theme}
        onToggleTheme={toggleTheme}
        viewLayout={viewLayout}
        onViewLayoutChange={setViewLayout}
        mode={mode}
        onModeChange={setMode}
        dimension={dimension}
        onDimensionChange={setDimension}
        updatedDate={dataset.updated_date}
        anchorModel={anchorModel}
        onClearAnchor={() => setAnchorModelId(null)}
        onExportImage={handleExportImage}
        isExporting={isExporting}
        onOpenMethodology={() => setIsMethodologyOpen(true)}
        filterControls={
          <FilterToolbar
            mode={mode}
            selectedVramGb={selectedVramGb}
            onSelectedVramChange={setSelectedVramGb}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            showArchived={showArchived}
            onShowArchivedChange={setShowArchived}
            archivedCount={archivedCount}
            visibleCount={filteredModels.length}
            totalCount={allModels.length}
            vramMatchedCount={vramMatchedCount}
          />
        }
      />

      <OverviewBar
        modelCount={dataset.model_count}
        archivedCount={archivedCount}
        topName={topModel?.model.name ?? null}
        topProvider={topModel?.model.provider ?? null}
        topScore={topModel?.score ?? null}
        modeLabel={mode === 'consumer' ? '大众选型' : '极客工程'}
        updatedAt={dataset.updated_at}
        auditPassed={dataset.audit_passed}
        scoringVersion={dataset.scoring_version}
      />

      {viewLayout === 'ladder' ? (
        <LadderBoard
          exportRef={exportRef}
          theme={theme}
          layout={layout}
          mode={mode}
          dimension={dimension}
          updatedDate={dataset.updated_date}
          anchorModel={anchorModel}
          anchorScore={anchorScore}
          pkModels={pkModels}
          selectedVramGb={selectedVramGb}
          onSelectDetail={handleSelectDetail}
          onToggleAnchor={handleToggleAnchor}
          onTogglePk={handleTogglePk}
        />
      ) : (
        <AaRankingTable
          key={viewLayout}
          exportRef={exportRef}
          scope={
            viewLayout === 'us_ranking'
              ? 'US'
              : viewLayout === 'cn_ranking'
                ? 'CN'
                : 'global'
          }
          models={filteredModels}
          mode={mode}
          updatedDate={dataset.updated_date}
          anchorModel={anchorModel}
          pkModels={pkModels}
          selectedVramGb={selectedVramGb}
          onSelectDetail={handleSelectDetail}
          onToggleAnchor={handleToggleAnchor}
          onTogglePk={handleTogglePk}
        />
      )}

      <footer className="mx-auto max-w-[1440px] px-4 pb-28 sm:px-6">
        <section
          aria-label="榜单说明与数据来源"
          className="rounded-2xl border border-line-1 bg-surface-1 px-5 py-5 text-sm leading-relaxed text-ink-3"
        >
          <h2 className="text-sm font-bold text-ink-1">
            AI 大模型天梯榜（LLM Leaderboard 2026）· {dataset.model_count} 款模型同尺排行
          </h2>
          <p className="mt-2">
            本榜把 Artificial Analysis Intelligence Index（含 GPQA、MMLU-Pro、HLE、AIME、MATH-500、Coding Index、SciCode）、LMArena（Text / 中文 / Vision Elo）、LiveBench、SWE-bench Verified（单次尝试）、LiveCodeBench、Command Code GDPval（人类专家≈1450）与 OpenRouter 价格数据逐源归一化到同一把尺子：60 分恒等于数据源中位数、84 分恒等于前 5%，头部经软顶压缩防虚高，维度合成以几何均值约束偏科、缺项按覆盖度向先验收缩。当前在榜 {dataset.model_count} 款（含历史归档
            {archivedCount} 款），综合战力（选型版）前三为 Claude Opus 5.6、GPT-6.3 Astra、Claude Opus 5.5。
          </p>
          <p className="mt-2">
            八个维度：综合战力（选型版 62% 硬核性能指数 + 18% Arena + 12% 中文 + 8% 多模态；极客版 80% 极客性能 + 8% Arena + 8% 速度 + 4% 上下文）、AA 智力榜、编程开发、逻辑推理、中文写作、多模态视觉、办公文档、API 性价比。选型版面向大众选型，极客版面向开发者工程视角（含显存过滤与本地部署信息）。数据同步于{' '}
            <span className="font-mono tabular-nums">{dataset.updated_date}</span>
            {' '}，评分版本 {dataset.scoring_version ?? 'v2.6'}。
          </p>
          <nav aria-label="数据与文档链接" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <a className="underline-offset-2 hover:underline" href="./data/models.json">
              完整数据 models.json
            </a>
            <a className="underline-offset-2 hover:underline" href="./leaderboard-data.json">
              结构化副本 leaderboard-data.json
            </a>
            <a className="underline-offset-2 hover:underline" href="./llms.txt">
              AI 摘要 llms.txt
            </a>
            <a className="underline-offset-2 hover:underline" href="./sitemap.xml">
              站点地图 sitemap.xml
            </a>
            <a
              className="underline-offset-2 hover:underline"
              href="https://github.com/orderye/AI-Large-Model-Leaderboard"
              rel="noopener noreferrer"
              target="_blank"
            >
              GitHub 仓库（含评分方法说明）
            </a>
          </nav>
        </section>
      </footer>

      <ModelDetailModal
        key={detailModel?.id ?? 'closed'}
        model={detailModel}
        theme={theme}
        initialMode={mode}
        isAnchor={detailModel ? anchorModelId === detailModel.id : false}
        isPkSelected={detailModel ? pkIds.includes(detailModel.id) : false}
        onClose={() => handleSelectDetail(null)}
        onToggleAnchor={handleToggleAnchor}
        onTogglePk={handleTogglePk}
      />

      <PkDockAndModal
        theme={theme}
        pkModels={pkModels}
        isModalOpen={isPkModalOpen}
        onOpenModal={() => setIsPkModalOpen(true)}
        onCloseModal={() => setIsPkModalOpen(false)}
        onRemoveModel={(id) => {
          setPkIds((prev) => prev.filter((x) => x !== id));
          setIsPkModalOpen(false);
        }}
        onClearAll={() => {
          setPkIds([]);
          setIsPkModalOpen(false);
        }}
      />

      <ToastHost />

      <MethodologyModal
        isOpen={isMethodologyOpen}
        dataset={dataset}
        onClose={() => setIsMethodologyOpen(false)}
      />
    </div>
  );
}
