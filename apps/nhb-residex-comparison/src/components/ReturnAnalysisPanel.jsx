const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatDate(value) {
  return dateFormatter.format(new Date(`${value}T00:00:00Z`));
}

function formatQuarter(value) {
  const [year, month] = value.split('-');
  return `${year} Q${Math.ceil(Number(month) / 3)}`;
}

function formatQuarterShort(value) {
  if (!value) return '';
  const [year, month] = value.split('-');
  return `${year.slice(-2)} Q${Math.ceil(Number(month) / 3)}`;
}

function formatQuarterRange(start, end) {
  if (!start || !end) return 'Selected window';
  return `${formatQuarterShort(start)} → ${formatQuarterShort(end)}`;
}

function earliestDate(rows, key) {
  return rows.map((row) => row[key]).filter(Boolean).sort()[0] ?? null;
}

function latestDate(rows, key) {
  return rows.map((row) => row[key]).filter(Boolean).sort().at(-1) ?? null;
}

function formatPercent(value) {
  return Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function ReturnPill({ value }) {
  if (!Number.isFinite(value)) {
    return <span className="nhb-return-pill is-na">N/A</span>;
  }
  const rounded = Math.abs(value) < 0.005 ? 0 : value;
  const direction = rounded > 0 ? 'is-positive' : rounded < 0 ? 'is-negative' : 'is-neutral';
  const arrow = rounded > 0 ? '▲' : rounded < 0 ? '▼' : '–';
  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
  return (
    <span className={`nhb-return-pill ${direction}`}>
      <span aria-hidden="true">{arrow}</span>
      {sign}{formatPercent(rounded)}%
    </span>
  );
}

function SeriesHead({ row }) {
  return (
    <span className="nhb-return-series nhb-return-series-head">
      <span className={`nhb-series-swatch${row.isBenchmark ? ' is-benchmark' : ''}`} style={{ '--swatch-color': row.color }} aria-hidden="true" />
      <span className="nhb-return-series-name">{row.label}</span>
    </span>
  );
}

export default function ReturnAnalysisPanel({ analysis, onClear }) {
  if (!analysis) return null;

  const isPoint = analysis.mode === 'point';
  const isFull = analysis.mode === 'full';
  const inceptionDate = earliestDate(analysis.rows, 'firstDate');
  const latestObservationDate = latestDate(analysis.rows, 'latestDate') ?? analysis.latestDate ?? analysis.endDate;
  const toLatestHeader = formatQuarterRange(analysis.selectedDate, latestObservationDate);
  const fromInceptionHeader = formatQuarterRange(inceptionDate, analysis.selectedDate);
  const windowHeader = formatQuarterRange(analysis.startDate, analysis.endDate);
  const fullPeriodHeader = formatQuarterRange(inceptionDate, latestObservationDate);
  const pointFullPeriodLatestDate = latestDate(analysis.rows, 'fullPeriodLatestDate') ?? latestObservationDate;
  const pointFullPeriodHeader = formatQuarterRange(inceptionDate, pointFullPeriodLatestDate);

  // Transposed: rows = periods/metrics, columns = series
  const metricRows = isPoint
    ? [
        { key: 'inceptionToSelected', label: fromInceptionHeader },
        { key: 'selectedToLatest', label: toLatestHeader },
        { key: 'fullPeriodReturnPct', label: pointFullPeriodHeader },
      ]
    : isFull
      ? [{ key: 'returnPct', label: fullPeriodHeader }]
      : [
          { key: 'returnPct', label: windowHeader },
          { key: 'fullPeriodReturnPct', label: fullPeriodHeader },
        ];

  return (
    <section className="nhb-return-card" aria-live="polite" aria-labelledby="nhb-return-heading">
      <div className="nhb-return-header">
        <div>
          <h2 id="nhb-return-heading">Return analysis</h2>
          <p className="nhb-muted">
            {isPoint ? (
              <>Selected <strong>{formatQuarter(analysis.selectedDate)}</strong> ({formatDate(analysis.selectedDate)}) · latest <strong>{formatQuarter(analysis.latestDate)}</strong></>
            ) : isFull ? (
              <><strong>Full period</strong> · first to last available observation</>
            ) : (
              <>Window <strong>{formatQuarter(analysis.startDate)}</strong> → <strong>{formatQuarter(analysis.endDate)}</strong></>
            )}
          </p>
        </div>
        {onClear && (
          <button type="button" className="nhb-action-button" onClick={onClear} disabled={isFull}>Clear selection</button>
        )}
      </div>

      <div className="nhb-return-table-wrap">
        <table className="nhb-return-table nhb-return-table-transposed">
          <thead>
            <tr>
              <th scope="col">Period</th>
              {analysis.rows.map((row) => (
                <th scope="col" key={row.id}>
                  <SeriesHead row={row} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metricRows.map((metric) => (
              <tr key={metric.key}>
                <th scope="row" className="nhb-return-metric-label">{metric.label}</th>
                {analysis.rows.map((row) => (
                  <td key={row.id} data-label={row.label}>
                    <ReturnPill value={row[metric.key]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="nhb-return-note">
        {isFull
          ? 'Full period compares each series’ first and last available observation.'
          : isPoint
            ? 'Rows show inception→selected, selected→latest, and inception→latest.'
            : 'Window covers selected quarters; full period compares first and latest.'}
      </p>
    </section>
  );
}
