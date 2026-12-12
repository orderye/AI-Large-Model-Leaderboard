import { toPng } from 'html-to-image';
import { AlertTriangle } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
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
import { showToast } from './utils/toast';
import { matchModelVram } from './utils/vramFilter';

export default function App() {
  const { dataset, loading, error } = useModelsData();
  const { theme, toggleTheme } = useTheme();

  const [viewLayout, setViewLayout] = useState<ViewLayout>('ladder');
  const [mode, setMode] = useState<AudienceMode>('consumer');
  const [dimension, setDimension] = useState<DimensionKey>('overall');
  const [selectedVramGb, setSelectedVramGb] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [anchorModelId, setAnchorModelId] = useState<string | null>(null);
  const [pkIds, setPkIds] = useState<string[]>([]);
  const [isPkModalOpen, setIsPkModalOpen] = useState(false);
  const [detailModel, setDetailModel] = useState<LLMModel | null>(null);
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
          <div className="mx-auto max-w-[1440px] px-3 py-2 sm:px-6 sm:py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-2">
                <div className="skeleton h-4 w-40 rounded" />
                <div className="skeleton h-3 w-56 rounded" />
              </div>
              <div className="skeleton h-8 w-64 rounded-xl" />
              <div className="skeleton h-8 w-44 rounded-xl" />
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
        <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
          <div className="rounded-2xl border border-line-1 bg-surface-1 p-4">
            <div className="mb-4 flex items-center justify-between">
              <div className="skeleton h-6 w-56 rounded" />
              <div className="skeleton h-4 w-28 rounded" />
            </div>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, c) => (
                <div key={c} className="space-y-3">
                  <div className="skeleton h-5 w-24 rounded" />
                  {Array.from({ length: c === 0 ? 5 : 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="skeleton h-[84px] rounded-xl"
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
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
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
          onSelectDetail={setDetailModel}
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
          onSelectDetail={setDetailModel}
          onToggleAnchor={handleToggleAnchor}
          onTogglePk={handleTogglePk}
        />
      )}

      <ModelDetailModal
        key={detailModel?.id ?? 'closed'}
        model={detailModel}
        theme={theme}
        initialMode={mode}
        isAnchor={detailModel ? anchorModelId === detailModel.id : false}
        isPkSelected={detailModel ? pkIds.includes(detailModel.id) : false}
        onClose={() => setDetailModel(null)}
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
