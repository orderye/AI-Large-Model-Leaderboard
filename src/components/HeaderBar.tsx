import { useEffect, useState, type ReactNode } from 'react';
import {
  BookOpen,
  Crosshair,
  Download,
  LayoutGrid,
  Loader2,
  Moon,
  Sparkles,
  Sun,
  Terminal,
  Trophy,
  X,
} from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';
import type {
  AudienceMode,
  DimensionKey,
  LLMModel,
  ViewLayout,
} from '../types/model';
import { DIMENSIONS } from '../types/model';

interface HeaderBarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  viewLayout: ViewLayout;
  onViewLayoutChange: (layout: ViewLayout) => void;
  mode: AudienceMode;
  onModeChange: (mode: AudienceMode) => void;
  dimension: DimensionKey;
  onDimensionChange: (dim: DimensionKey) => void;
  updatedDate: string;
  anchorModel: LLMModel | null;
  onClearAnchor: () => void;
  onExportImage: () => void;
  isExporting: boolean;
  onOpenMethodology: () => void;
  filterControls: ReactNode;
}

const VIEW_TABS: Array<{ key: ViewLayout; label: string; icon: ReactNode }> = [
  { key: 'ladder', label: '四列天梯', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
  { key: 'ranking', label: 'AA 综合榜', icon: <Trophy className="h-3.5 w-3.5" /> },
  { key: 'us_ranking', label: '美国榜', icon: <span aria-hidden="true" className="rounded-sm bg-surface-4 px-1 font-mono text-xs leading-4 font-semibold text-ink-3">US</span> },
  { key: 'cn_ranking', label: '中国榜', icon: <span aria-hidden="true" className="rounded-sm bg-surface-4 px-1 font-mono text-xs leading-4 font-semibold text-ink-3">CN</span> },
];

export function HeaderBar({
  theme,
  onToggleTheme,
  viewLayout,
  onViewLayoutChange,
  mode,
  onModeChange,
  dimension,
  onDimensionChange,
  updatedDate,
  anchorModel,
  onClearAnchor,
  onExportImage,
  isExporting,
  onOpenMethodology,
  filterControls,
}: HeaderBarProps) {
  const activeDimConfig = DIMENSIONS.find((d) => d.key === dimension);

  // 滚动后给顶栏加一点层次：更实的底色 + 投影，避免与内容糊在一起
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`glass-header sticky top-0 z-30 border-b border-line-2 transition-shadow duration-160 ${
        scrolled ? 'shadow-sm' : 'shadow-none'
      }`}
    >
      <div className="mx-auto max-w-[1440px] px-4 py-2 sm:px-8 sm:py-3">
        {/* 第一行：品牌 + 主导航视图切换 + 模式/主题/工具栏 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* 左侧：品牌标识 */}
          <div className="flex items-center gap-2.5">
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <h1 className="text-[16px] font-semibold tracking-tight text-ink-1">
                  AI 大模型天梯榜
                </h1>
                <span className="rounded-full bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-ink-2">
                  2026
                </span>
              </div>
              <p className="hidden text-xs text-ink-3 sm:block">
                实时多源评测 · 同步于{' '}
                <span className="font-mono tabular-nums text-ink-2">
                  {updatedDate}
                </span>
              </p>
            </div>
          </div>

          {/* 中央：主导航视图切换（四列天梯 / AA 综合榜 / 美国榜 / 中国榜） */}
          <nav
            aria-label="主榜单视图"
            className="no-scrollbar order-3 inline-flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto rounded-full border border-line-1 bg-surface-3 p-1 sm:order-2"
          >
            {VIEW_TABS.map((tab) => {
              const active = viewLayout === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onViewLayoutChange(tab.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`pressable inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                    active
                      ? 'bg-surface-card text-ink-1 shadow-xs ring-1 ring-black/5 dark:bg-surface-4 dark:ring-white/10'
                      : 'text-ink-3 hover:bg-hover-soft hover:text-ink-1'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* 右侧：大众/极客切换 + 主题切换 + 公式 + 导出 */}
          <div className="order-2 flex items-center gap-2 sm:order-3">
            <div
              className="inline-flex items-center rounded-full border border-line-1 bg-surface-3 p-0.5"
              role="tablist"
              aria-label="视角模式切换"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'consumer'}
                title="选型版：面向大众的综合战力视角"
                onClick={() => onModeChange('consumer')}
                className={`pressable inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  mode === 'consumer'
                    ? 'bg-surface-card text-ink-1 shadow-xs ring-1 ring-black/5 dark:bg-surface-4 dark:ring-white/10'
                    : 'text-ink-3 hover:text-ink-1'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                <span className="hidden sm:inline">选型版</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'dev'}
                title="极客版：面向开发者的工程视角"
                onClick={() => onModeChange('dev')}
                className={`pressable inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  mode === 'dev'
                    ? 'bg-surface-card text-ink-1 shadow-xs ring-1 ring-black/5 dark:bg-surface-4 dark:ring-white/10'
                    : 'text-ink-3 hover:text-ink-1'
                }`}
              >
                <Terminal className="h-3 w-3" />
                <span className="hidden sm:inline">极客版</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? '切换为日间模式' : '切换为夜间模式'}
              title={theme === 'dark' ? '切换为日间模式' : '切换为夜间模式'}
              className="pressable inline-flex h-9 w-9 items-center justify-center rounded-full border border-line-1 bg-surface-card text-ink-2 shadow-xs hover:bg-hover-soft hover:text-ink-1"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenMethodology}
              className="pressable inline-flex h-9 items-center gap-1.5 rounded-full border border-line-1 bg-surface-card px-3 text-xs font-medium text-ink-2 shadow-xs hover:bg-hover-soft hover:text-ink-1"
            >
              <BookOpen className="h-3.5 w-3.5 opacity-75" />
              <span className="hidden lg:inline">算法</span>
            </button>

            <button
              type="button"
              onClick={onExportImage}
              disabled={isExporting}
              className="pressable inline-flex h-9 items-center gap-1.5 rounded-full bg-ink-1 px-4 text-xs font-semibold text-surface-1 shadow-xs hover:opacity-85 disabled:cursor-wait disabled:opacity-60"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {isExporting ? '生成中...' : '导出长图'}
              </span>
            </button>
          </div>
        </div>

        {/* 第二行：评测维度 + 筛选控件同排（排行榜视图仅保留筛选控件） */}
        <div className="mt-2.5 border-t border-line-2 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {viewLayout === 'ladder' ? (
              <div className="relative min-w-0 flex-1">
                <div className="flex min-w-[200px] items-center gap-2 py-0.5">
                  <span className="shrink-0 text-xs font-medium text-ink-3">
                    评测维度
                  </span>
                  <div className="no-scrollbar inline-flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto rounded-full border border-line-1 bg-surface-3 p-1">
                  {DIMENSIONS.map((dim) => {
                    const active = dim.key === dimension;
                    return (
                      <button
                        key={dim.key}
                        type="button"
                        onClick={() => onDimensionChange(dim.key)}
                        aria-pressed={active}
                        className={`pressable inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                          active
                            ? 'bg-surface-card text-ink-1 shadow-xs ring-1 ring-black/5 dark:bg-surface-4 dark:ring-white/10'
                            : 'text-ink-3 hover:bg-hover-soft hover:text-ink-1'
                        }`}
                      >
                        {dim.key === 'aa_intelligence' && (
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              active ? 'bg-ink-1' : 'bg-slate-400'
                            }`}
                          />
                        )}
                        <span>{dim.label}</span>
                      </button>
                    );
                  })}
                  </div>
                </div>
                <div className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-surface-1 to-transparent sm:hidden" />
              </div>
            ) : (
              <div className="flex-1" />
            )}

            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 text-xs">
              {filterControls}
              {anchorModel && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-50 px-3 py-0.5 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200">
                  <Crosshair className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                  <span>
                    100% 基准: <strong>{anchorModel.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={onClearAnchor}
                    title="取消基准线"
                    aria-label="取消基准线"
                    className="ml-0.5 rounded-full p-0.5 hover:bg-amber-200/70 dark:hover:bg-amber-500/30"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          </div>
          {!anchorModel && (
            <p className="mt-1.5 hidden max-w-[92%] truncate text-xs text-ink-3/90 xl:block">
              {activeDimConfig?.description}
            </p>
          )}
        </div>
      </div>
    </header>
  );
}
