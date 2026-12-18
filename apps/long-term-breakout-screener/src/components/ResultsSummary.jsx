import React from 'react';
import { StatCard } from '@common-screener';
import {
  formatInteger,
  formatPercent,
  formatSignedPercent,
} from '../utils/formatting.js';

export default function ResultsSummary({ stats }) {
  const count = stats?.count ?? 0;
  const athCount = stats?.athCount ?? 0;
  const avgReturn = stats?.avgReturn;
  const avgCagr = stats?.avgCagr;
  const winRate = stats?.winRate;
  const emptyHelper = 'No events match the current filters';
  const returnTone = avgReturn == null ? 'neutral' : avgReturn > 0 ? 'positive' : avgReturn < 0 ? 'negative' : 'neutral';
  const cagrTone = avgCagr == null ? 'neutral' : avgCagr > 0 ? 'positive' : avgCagr < 0 ? 'negative' : 'neutral';
  const winTone = winRate == null ? 'neutral' : winRate >= 50 ? 'positive' : 'neutral';

  return (
    <div className="ltb-summary-grid" aria-label="Filtered breakout summary">
      <StatCard
        label="Matching breakouts"
        value={formatInteger(count)}
        helper={`${formatInteger(stats?.uniqueCompanies ?? 0)} companies · ${formatInteger(stats?.openCount ?? 0)} open · ${formatInteger(stats?.closedCount ?? 0)} closed`}
      />
      <StatCard
        label="ATH breakouts"
        value={formatInteger(athCount)}
        helper={count > 0
          ? `${formatPercent((athCount / count) * 100, { digits: 1 })} of matching breakouts`
          : emptyHelper}
        tone="neutral"
      />
      <StatCard
        label="Average return"
        value={avgReturn == null ? '—' : formatSignedPercent(avgReturn)}
        helper={count > 0 ? 'Arithmetic mean of non-null returns' : emptyHelper}
        tone={returnTone}
      />
      <StatCard
        label="Average CAGR"
        value={avgCagr == null ? '—' : formatSignedPercent(avgCagr)}
        helper={count > 0 ? 'Arithmetic mean of non-null CAGR values' : emptyHelper}
        tone={cagrTone}
      />
      <StatCard
        label="Win rate"
        value={winRate == null ? '—' : formatPercent(winRate, { digits: 1 })}
        helper={count > 0
          ? `${formatInteger(stats?.wins ?? 0)} positive of ${formatInteger(stats?.returnsCount ?? 0)} with return data`
          : emptyHelper}
        tone={winTone}
      />
    </div>
  );
}
