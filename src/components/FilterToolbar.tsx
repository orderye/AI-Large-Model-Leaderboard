import { Archive, Cpu, Search, X } from 'lucide-react';
import type { AudienceMode } from '../types/model';
import { VRAM_PRESETS } from '../utils/vramFilter';

interface FilterToolbarProps {
  mode: AudienceMode;
  selectedVramGb: number | null;
  onSelectedVramChange: (vram: number | null) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  showArchived: boolean;
  onShowArchivedChange: (v: boolean) => void;
  archivedCount: number;
  visibleCount: number;
  totalCount: number;
  vramMatchedCount: number;
}

export function FilterToolbar({
  mode,
  selectedVramGb,
  onSelectedVramChange,
  searchQuery,
  onSearchChange,
  showArchived,
  onShowArchivedChange,
  archivedCount,
  visibleCount,
  totalCount,
  vramMatchedCount,
}: FilterToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {/* 仅极客版保留「我的显卡能跑谁」显存高亮选择器 */}
      {mode === 'dev' && (
        <div className="flex h-8 items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-50/70 px-2 dark:border-emerald-400/20 dark:bg-emerald-500/10">
          <Cpu className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          <label
            htmlFor="vram-selector"
            className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300"
          >
            显存
          </label>
          <select
            id="vram-selector"
            value={selectedVramGb === null ? '' : String(selectedVramGb)}
            onChange={(e) =>
              onSelectedVramChange(
                e.target.value === '' ? null : Number(e.target.value)
              )
            }
            className="rounded-full bg-surface-1 px-2 py-0.5 text-[11px] font-medium text-ink-1 outline-none ring-1 ring-emerald-500/30 focus:ring-emerald-500 dark:ring-emerald-400/30"
          >
            {VRAM_PRESETS.map((p) => (
              <option
                key={p.label}
                value={p.vramGb === null ? '' : String(p.vramGb)}
              >
                {p.label} ({p.hint})
              </option>
            ))}
          </select>
          {selectedVramGb !== null && (
            <span className="rounded-full bg-emerald-600/15 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300">
              {vramMatchedCount} 可跑
            </span>
          )}
        </div>
      )}

      <div className="relative max-sm:min-w-0 max-sm:flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="搜索模型或厂商"
          aria-label="搜索模型、厂商或标签"
          className="h-8 w-full min-w-0 flex-1 rounded-full border border-line-1 bg-surface-3 py-1 pr-7 pl-8 text-xs text-ink-1 placeholder:text-ink-3/80 outline-none transition-[width,border-color] duration-200 focus:border-indigo-500 focus:bg-surface-1 sm:w-44 sm:flex-none sm:focus:w-56 dark:focus:border-indigo-400/60 [&::-webkit-search-cancel-button]:appearance-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="清空搜索"
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded text-ink-3 hover:text-ink-1"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => onShowArchivedChange(!showArchived)}
        aria-pressed={showArchived}
        className={`pressable inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium ${
          showArchived
            ? 'border-amber-400/60 bg-amber-50 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200'
            : 'border-line-1 bg-surface-3 text-ink-2 hover:text-ink-1 dark:hover:bg-white/[0.07]'
        }`}
        title="超过 12 个月未更新的早期经典模型默认归档折叠，点击可展开作跨代对比"
      >
        <Archive className="h-3.5 w-3.5" />
        <span>历史归档</span>
        {archivedCount > 0 && (
          <span
            className={`rounded-full px-1.5 py-px font-mono text-[10px] font-bold tabular-nums ${
              showArchived
                ? 'bg-amber-500/20 text-amber-900 dark:text-amber-200'
                : 'bg-surface-4 text-ink-2'
            }`}
          >
            {archivedCount}
          </span>
        )}
      </button>

      <span className="inline-flex h-8 items-center rounded-full bg-surface-3 px-3 font-mono text-[11px] font-semibold tabular-nums text-ink-3">
        {showArchived ? `${visibleCount}/${totalCount}` : `${visibleCount} 在榜`}
      </span>
    </div>
  );
}
