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
    <div className="min-w-0 rounded-[20px] border border-line-1 bg-surface-card px-4 py-4 shadow-[0_2px_10px_rgba(74,64,44,0.05)] sm:px-5 dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-3">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div className="mt-2 truncate text-[32px] leading-none font-extrabold tracking-tight text-ink-1 tabular-nums sm:text-[36px]">
        {children}
      </div>
      <div className="mt-2 truncate text-xs text-ink-3">{sub}</div>
    </div>
  );
}

/**
 * 顶部大号数字概览（首尔空间风格）：状态胶囊 + 大号数字 + 卡片分组。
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
      className="mx-auto max-w-[1440px] px-4 pt-5 sm:px-6"
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          dotClass="bg-accent"
          label="在册模型"
          sub={archivedCount > 0 ? `含历史归档 ${archivedCount} 款` : '多源评测同尺换算'}
        >
          {modelCount}
        </StatCard>
        <StatCard
          dotClass="bg-rust"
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
          dotClass="bg-accent"
          label="数据更新"
          sub={updatedRest.join(' ') || '同步时间见数据文件'}
        >
          <span className="text-[24px] sm:text-[28px]">{updatedDate}</span>
        </StatCard>
        <StatCard
          dotClass={auditPassed ? 'bg-accent' : 'bg-rust'}
          label="审核状态"
          sub={scoringVersion ? `评分版本 ${scoringVersion}` : '评分版本未标注'}
        >
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 align-middle text-[15px] font-bold ${
              auditPassed
                ? 'bg-accent-soft text-accent'
                : 'bg-rust-soft text-rust'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${auditPassed ? 'bg-accent' : 'bg-rust'}`}
              aria-hidden="true"
            />
            {auditLabel}
          </span>
        </StatCard>
      </div>
    </section>
  );
}
