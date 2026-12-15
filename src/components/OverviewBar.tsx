import type { ReactNode } from 'react';

interface OverviewBarProps {
  modelCount: number;
  archivedCount: number;
  topName: string | null;
  topProvider: string | null;
  topScore: number | null;
  modeLabel: string;
  updatedAt: string;
  auditPassed: boolean | undefined;
  scoringVersion: string | undefined;
}

function StatCard({
  dotClass,
  label,
  children,
  sub,
}: {
  dotClass: string;
  label: string;
  children: ReactNode;
  sub: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-line-1 bg-surface-card p-5 shadow-xs">
      <div className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.08em] text-ink-3">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div className="mt-2 truncate text-[32px] leading-none font-semibold tracking-tight text-ink-1 tabular-nums sm:text-[36px]">
        {children}
      </div>
      <div className="mt-2 truncate text-xs text-ink-3">{sub}</div>
    </div>
  );
}

/**
 * 顶部大号数字概览（Tone）：静默卡片 + 大号数字 + 状态胶囊。
 * 全部数字取现有 dataset 动态渲染，不写死。
 */
export function OverviewBar({
  modelCount,
  archivedCount,
  topName,
  topProvider,
  topScore,
  modeLabel,
  updatedAt,
  auditPassed,
  scoringVersion,
}: OverviewBarProps) {
  const [updatedDate, ...updatedRest] = updatedAt.split(' ');
  const auditLabel =
    auditPassed === true ? 'audit 通过' : auditPassed === false ? 'audit 未通过' : 'audit 未知';
  return (
    <section
      aria-label="榜单概览"
      className="mx-auto max-w-[1440px] px-4 pt-6 sm:px-8"
    >
      <div className="grid grid-cols-2 gap-4 lg:gap-6">
        <StatCard
          dotClass="bg-slate-400"
          label="在册模型"
          sub={archivedCount > 0 ? `含历史归档 ${archivedCount} 款` : '多源评测同尺换算'}
        >
          {modelCount}
        </StatCard>
        <StatCard
          dotClass="bg-ink-1"
          label={`榜首 · ${modeLabel}`}
          sub={
            topName ? (
              <>
                <span className="font-semibold text-ink-2">{topName}</span>
                {topProvider ? ` · ${topProvider}` : ''}
              </>
            ) : (
              '暂无数据'
            )
          }
        >
          {topScore !== null ? topScore.toFixed(1) : '—'}
        </StatCard>
        <StatCard
          dotClass="bg-slate-400"
          label="数据更新"
          sub={updatedRest.join(' ') || '同步时间见数据文件'}
        >
          <span className="text-[24px] sm:text-[28px]">{updatedDate}</span>
        </StatCard>
        <StatCard
          dotClass={auditPassed ? 'bg-success' : 'bg-danger'}
          label="审核状态"
          sub={scoringVersion ? `评分版本 ${scoringVersion}` : '评分版本未标注'}
        >
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 align-middle text-base font-semibold ${
              auditPassed
                ? 'bg-success-soft text-emerald-700 dark:text-emerald-300'
                : 'bg-danger-soft text-rose-700 dark:text-rose-300'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${auditPassed ? 'bg-success' : 'bg-danger'}`}
              aria-hidden="true"
            />
            {auditLabel}
          </span>
        </StatCard>
      </div>
    </section>
  );
}
